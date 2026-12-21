import { eventChannel } from 'redux-saga';
import {
  call,
  put,
  race,
  select,
  take,
  takeEvery,
  takeLatest,
} from 'redux-saga/effects';
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  FieldPath,
  getDoc,
  getDocs,
  updateDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { types, actions } from '../modules/conversations';
import {
  types as memberTypes,
  actions as memberActions,
} from '../modules/members';
import { getSignedInUid } from '../../lib/firebaseAuth';
import { isChatFlag, clearChatFlag } from '../../lib/chatFlags';
import { getConversationStore } from '../../lib/firebase';
import { uploadChatMedia } from '../../lib/chatMedia';
import { describeAuthState } from '../../lib/firebaseAuth';
import {
  announcementThreadId,
  announcementThreadName,
  conversationId,
  broadcastConversationId,
  SEND_KINDS,
  CONVERSATIONS_COLLECTION,
  CONVERSATION_FIELDS,
  DELETED_MESSAGE_TEXT,
  MESSAGES_SUBCOLLECTION,
  MESSAGE_FIELDS,
  normaliseConversation,
  normaliseMessage,
} from '../../lib/conversationSchema';

/**
 * Conversations involving one participant, addressed by the id Firestore
 * uses -- a raw Kinetic member id for a student, or staff_{space}_{username}
 * for a staff member. Passing no id listens to every conversation the rules
 * allow, which is what the inbox and conversation list want.
 */
export const conversationsQuery = (store, participantId) => {
  const conversations = collection(store, CONVERSATIONS_COLLECTION);

  // Matches useMessageThreads() in the mobile app exactly, including the
  // orderBy: that is the shape firestore.indexes.json declares an index for
  // (participantIds CONTAINS + updatedAt DESC), and the shape these rules
  // were written against.
  return participantId
    ? query(
        conversations,
        where(
          CONVERSATION_FIELDS.participantIds,
          'array-contains',
          participantId,
        ),
        orderBy(CONVERSATION_FIELDS.updatedAt, 'desc'),
      )
    : query(conversations);
};

/**
 * Messages within one conversation, oldest first so the thread reads top to
 * bottom without the UI having to re-sort.
 */
export const messagesQuery = (store, conversationDocId) =>
  query(
    collection(
      store,
      CONVERSATIONS_COLLECTION,
      conversationDocId,
      MESSAGES_SUBCOLLECTION,
    ),
    orderBy(MESSAGE_FIELDS.createdAt, 'asc'),
  );

/**
 * Wraps a Firestore onSnapshot listener in a saga event channel, following
 * the same shape as sagas/discussions.js -- the snapshot callback plays the
 * role of socket.onmessage, and unsubscribe() the role of socket.close().
 *
 * Because this is a live listener rather than a fetch, a message sent from
 * a student's phone reaches the portal without a refresh.
 */
export function registerSnapshotChannel(firestoreQuery, mapSnapshot) {
  return eventChannel(emit => {
    const unsubscribe = onSnapshot(
      firestoreQuery,
      snapshot => emit({ data: mapSnapshot(snapshot) }),
      error => emit({ error }),
    );

    return unsubscribe;
  });
}

export function* watchConversationSnapshots({ payload } = {}) {
  const store = getConversationStore();

  if (!store) {
    yield put(
      actions.setConversationsError(
        'Firebase is not configured for this space.',
      ),
    );
    return;
  }

  const viewerId = payload && payload.participantId;
  const channel = yield call(
    registerSnapshotChannel,
    conversationsQuery(store, viewerId),
    snapshot =>
      snapshot.docs.map(doc =>
        normaliseConversation(doc.id, doc.data(), viewerId),
      ),
  );

  try {
    while (true) {
      // Either a snapshot, or the last page showing conversations going
      // away. Without the second the listener would run for the rest of the
      // session, billing reads for a list nobody is looking at.
      const { event, stop } = yield race({
        event: take(channel),
        stop: take(types.UNSUBSCRIBE_CONVERSATIONS),
      });
      if (stop) {
        break;
      }
      if (event.error) {
        const detail = yield call(describeAuthState);
        yield put(
          actions.setConversationsError(`${event.error.message} (${detail})`),
        );
      } else {
        yield put(actions.setConversations(event.data));
      }
    }
  } finally {
    // Closes the channel and with it the Firestore listener, whether this
    // task was cancelled by a newer subscription or stopped by the page
    // being left. Closing an already-closed channel does nothing.
    channel.close();
  }
}

/**
 * The school's single announcement thread.
 *
 * Followed by id rather than by query: it deliberately carries no
 * participantIds, and the conversation query matches on participation, so no
 * query can ever return it. Without this listener the thread is written and
 * protected correctly but never appears anywhere.
 *
 * Failures are deliberately swallowed. A school that has never posted an
 * announcement has no such document, and rules that do not yet permit reading
 * one are a deployment state rather than a bug -- neither should take the rest
 * of the conversation list down with it.
 */
export function* watchAnnouncementThread({ payload } = {}) {
  const store = getConversationStore();
  const spaceSlug = payload && payload.spaceSlug;
  const domain = payload && payload.domain;
  const viewerId = payload && payload.participantId;

  if (!store || !spaceSlug || !domain) {
    return;
  }

  const channel = yield call(
    registerSnapshotChannel,
    doc(
      store,
      CONVERSATIONS_COLLECTION,
      announcementThreadId(spaceSlug, domain),
    ),
    snapshot =>
      snapshot.exists()
        ? normaliseConversation(snapshot.id, snapshot.data(), viewerId)
        : null,
  );

  try {
    while (true) {
      // Started by the same action as the conversations listener, so it
      // stops on the same one.
      const { event, stop } = yield race({
        event: take(channel),
        stop: take(types.UNSUBSCRIBE_CONVERSATIONS),
      });
      if (stop) {
        break;
      }
      if (event.error) {
        console.warn(
          '[conversations] announcement thread unavailable',
          event.error,
        );
        yield put(actions.setAnnouncementThread(null));
      } else {
        yield put(actions.setAnnouncementThread(event.data));
      }
    }
  } finally {
    channel.close();
  }
}

export function* watchMessageSnapshots({ payload } = {}) {
  const store = getConversationStore();

  if (!store || !payload || !payload.conversationId) {
    return;
  }

  const channel = yield call(
    registerSnapshotChannel,
    messagesQuery(store, payload.conversationId),
    snapshot => snapshot.docs.map(doc => normaliseMessage(doc.id, doc.data())),
  );

  try {
    while (true) {
      const { event, stop } = yield race({
        event: take(channel),
        stop: take(types.UNSUBSCRIBE_MESSAGES),
      });
      if (stop) {
        break;
      }
      yield put(
        event.error
          ? actions.setMessagesError(event.error.message)
          : actions.setMessages(event.data),
      );
    }
  } finally {
    channel.close();
  }
}

/**
 * Sends one message from a staff member to a student.
 *
 * The conversation document is written first, because firestore.rules decides
 * whether a message may be created by reading that document's participantIds
 * -- writing a message into a conversation that does not exist yet is
 * rejected. Merging rather than overwriting means a second message lands in
 * the same thread, and deriving the id from the pair (conversationId) means
 * the thread is the same one the mobile app uses.
 *
 * staffChat marks the thread as opened by staff, which waives the friends-only
 * rule so the student can reply without first being a friend. Only staff may
 * set it, which is exactly who sends from this portal.
 *
 * lastMessage, unreadCount, monitorable and hasJunior are deliberately NOT
 * written here: onChatMessageCreated owns them through the Admin SDK, and the
 * rules explicitly forbid a client asserting monitorable. updatedAt IS
 * written on creation -- see deliverTo for why the thread cannot wait for it.
 */
/**
 * Writes one message into one conversation. Shared by the single and
 * multi-recipient paths.
 */
function* deliverTo({
  store,
  memberId,
  staffId,
  spaceSlug,
  text,
  existingConversationId,
  broadcast,
  replyTo,
  attachment,
  // { question, options, multiple } for a poll; text is then its preview.
  poll,
  // A file already uploaded once for a send to several people -- each of
  // their threads points at the same copy rather than uploading it again.
  media: sharedMedia,
}) {
  // A broadcast MUST NOT resolve to the 1:1 pair id: that is the same
  // document as the member's ordinary conversation, and the merge below would
  // rewrite their existing chat into a broadcast.
  const id =
    existingConversationId ||
    (broadcast
      ? broadcastConversationId(memberId, staffId)
      : conversationId(memberId, staffId));

  // A thread shared with the program managers (see lib/programManagers.js)
  // is left as it is: its people are the Cloud Functions' to keep, and
  // firestore.rules refuses any write that would change them.
  let shared = false;
  if (!existingConversationId) {
    try {
      const snap = yield call(getDoc, doc(store, CONVERSATIONS_COLLECTION, id));
      shared = snap.exists() && snap.data().pmShared === true;
    } catch (e) {
      // firestore.rules refuses reading a thread that does not exist yet.
      // The writes below are still checked by the rules.
      if (e.code !== 'permission-denied') {
        throw e;
      }
    }
  }

  // Only when starting a thread. Replying into an existing one must not
  // touch the conversation document: merging staffChat/participantIds onto
  // a thread the app created (a broadcast, say) would quietly rewrite what
  // that thread is.
  if (!existingConversationId && !shared) {
    // Firestore rejects undefined field values, so only send what we have.
    const conversation = {
      [CONVERSATION_FIELDS.participantIds]: [memberId, staffId],
      staffChat: true,
      // Stamped here, not left to the Cloud Function. Every list orders by
      // updatedAt, and Firestore leaves a document with no value for the
      // ordered field out of the results entirely -- so a new thread was
      // invisible until onChatMessageCreated caught up, seconds later (more
      // on a cold start). The page waits for the thread to appear before it
      // follows its messages, so the first message to someone looked like it
      // had vanished until the page was reopened. The app's
      // upsertPairMessageThread stamps it the same way.
      [CONVERSATION_FIELDS.updatedAt]: serverTimestamp(),
    };
    if (spaceSlug) {
      conversation.spaceSlug = spaceSlug;
    }
    if (broadcast) {
      // One-way: broadcastWritable() in firestore.rules permits a write only
      // from broadcastSender, so a recipient can read the thread but not
      // reply into it. That rule is the ONLY thing enforcing this -- the
      // portal hiding its reply box is a convenience, not a control.
      //
      // The BJJ Members app reads staffBroadcast: it hides these threads from
      // the recipient's Messages list and surfaces them as a broadcast
      // notification, readable in BroadcastInboxScreen. The app can post
      // broadcasts too, via the Repliable toggle on its Announcements screen.
      //
      // Named staffBroadcast because `broadcast` on a MESSAGE means something
      // else entirely -- a fanned-out announcement delivery.
      conversation.staffBroadcast = true;
      conversation.broadcastSender = staffId;
    }

    yield call(setDoc, doc(store, CONVERSATIONS_COLLECTION, id), conversation, {
      merge: true,
    });
  }

  // A photo goes up before the message that carries it, so the message never
  // points at a file that is not there yet. After the thread is created, as
  // the file is stored under the thread's id.
  let media = sharedMedia || null;
  if (attachment) {
    media = yield call(uploadChatMedia, id, staffId, attachment);
  }

  yield call(
    addDoc,
    collection(store, CONVERSATIONS_COLLECTION, id, MESSAGES_SUBCOLLECTION),
    {
      // A photo may be sent on its own; the app shows an empty caption as none.
      [MESSAGE_FIELDS.body]: text || '',
      [MESSAGE_FIELDS.senderId]: staffId,
      // Server time, so ordering does not depend on the sender's clock.
      [MESSAGE_FIELDS.createdAt]: serverTimestamp(),
      // The message this answers, when staff picked one. Same field and shape
      // the app writes, so the quote shows on the member's phone as well.
      ...(replyTo ? { replyTo } : {}),
      // The same field the app writes, so the member's phone shows it as a
      // photo and the Cloud Function previews it as one.
      ...(media ? { media } : {}),
      // Staff only (pollAllowed in firestore.rules). Votes are added later,
      // each by the person voting.
      ...(poll ? { poll } : {}),
    },
  );
}

/**
 * Posts to the school's single announcement thread.
 *
 * Unlike a chat this has NO participantIds -- firestore.rules decides who may
 * read it from spaceSlug instead, which is what lets one thread serve a gym of
 * any size. The rules pin the document id, require announcement: true, and
 * reject the write outright if participantIds is present, so all three have to
 * be exactly right.
 */
function* deliverAnnouncement({
  store,
  staffId,
  spaceSlug,
  domain,
  text,
  audienceMembers,
  audienceStatus,
  attachment,
}) {
  const id = announcementThreadId(spaceSlug, domain);

  yield call(
    setDoc,
    doc(store, CONVERSATIONS_COLLECTION, id),
    {
      announcement: true,
      spaceSlug,
      domain,
      name: announcementThreadName(spaceSlug),
      monitorable: false,
    },
    { merge: true },
  );

  // Uploaded once, into the school's thread. fanOutAnnouncement copies the
  // `media` field into every member's delivered copy along with the text.
  let media = null;
  if (attachment) {
    media = yield call(uploadChatMedia, id, staffId, attachment);
  }

  yield call(
    addDoc,
    collection(store, CONVERSATIONS_COLLECTION, id, MESSAGES_SUBCOLLECTION),
    {
      [MESSAGE_FIELDS.body]: text || '',
      [MESSAGE_FIELDS.senderId]: staffId,
      [MESSAGE_FIELDS.createdAt]: serverTimestamp(),
      ...(media ? { media } : {}),
      // Same shape as sendAnnouncement() in the app, which is what the
      // fan-out function reads. `audience` is the programs filter the app
      // offers; the portal filters by member list instead, which arrives as
      // an explicit list of member ids in `audienceMembers`. The function
      // intersects that with the school's own members, so it can only ever
      // narrow the delivery, never widen it. Empty audience + no
      // audienceMembers means the whole school, as before.
      audience: [],
      ...(audienceMembers && audienceMembers.length ? { audienceMembers } : {}),
      // Display only: what the sender chose, for the app to show.
      ...(audienceStatus ? { audienceStatus } : {}),
    },
  );
}

/**
 * Creates a group chat and posts the first message into it.
 *
 * The id is auto-generated rather than derived: the sorted-pair scheme only
 * makes sense for a fixed two, and two groups can legitimately have the same
 * members. The creator must be among participantIds -- firestore.rules
 * requires it, and mayMessageIn() then passes on isGroup rather than needing
 * the friends-only waiver.
 */
function* deliverGroup({
  store,
  staffId,
  memberIds,
  spaceSlug,
  name,
  text,
  attachment,
}) {
  const participantIds = [staffId].concat(
    memberIds.filter(id => id !== staffId),
  );

  const conversation = {
    [CONVERSATION_FIELDS.participantIds]: participantIds,
    name: (name || '').trim(),
    isGroup: true,
    createdBy: staffId,
    [CONVERSATION_FIELDS.updatedAt]: serverTimestamp(),
  };
  if (spaceSlug) {
    conversation.spaceSlug = spaceSlug;
  }

  const created = yield call(
    addDoc,
    collection(store, CONVERSATIONS_COLLECTION),
    conversation,
  );

  // After the group exists, so the file sits under its id like any other.
  let media = null;
  if (attachment) {
    media = yield call(uploadChatMedia, created.id, staffId, attachment);
  }

  yield call(
    addDoc,
    collection(
      store,
      CONVERSATIONS_COLLECTION,
      created.id,
      MESSAGES_SUBCOLLECTION,
    ),
    {
      [MESSAGE_FIELDS.body]: text || '',
      [MESSAGE_FIELDS.senderId]: staffId,
      [MESSAGE_FIELDS.createdAt]: serverTimestamp(),
      ...(media ? { media } : {}),
    },
  );
}

export function* sendMessage({ payload } = {}) {
  const store = getConversationStore();
  const {
    memberId,
    memberIds,
    staffId,
    spaceSlug,
    text,
    // 'conversation' (default), 'broadcast', or 'announcement'.
    kind,
    domain,
    groupName,
    // Announcements only: narrow delivery to these member ids (a member
    // list resolved by the composer), and a label describing that choice.
    audienceMembers,
    audienceStatus,
    // Set when replying into a thread that is already open. Deriving an id
    // instead would be wrong: a member who has been broadcast to shares the
    // same deterministic 1:1 id, so a derived write can land in a broadcast
    // thread rather than the conversation on screen.
    conversationId: existingConversationId,
    // A reply into an open thread may quote the message it answers.
    replyTo,
    // A photo or GIF prepared by prepareChatMedia, uploaded before sending.
    attachment,
    // A poll, posted into the open thread.
    poll,
  } =
    payload || {};

  // One recipient, several, or a reply into an open thread.
  const recipients = (memberIds && memberIds.length
    ? memberIds
    : [memberId]
  ).filter(Boolean);

  const isAnnouncement = kind === SEND_KINDS.ANNOUNCEMENT;

  if (
    !store ||
    // A photo can be the whole message; otherwise there must be words.
    (!text && !attachment) ||
    !staffId ||
    // An announcement is addressed to the whole school, so it needs no
    // recipients -- but it does need to know which school.
    (isAnnouncement && (!spaceSlug || !domain)) ||
    (!isAnnouncement && !existingConversationId && recipients.length < 1)
  ) {
    yield put(
      actions.setSendError('Cannot send: the message thread is not ready.'),
    );
    return;
  }

  yield put(actions.setSending(true));

  try {
    if (kind === SEND_KINDS.ANNOUNCEMENT) {
      // Belt and braces with the composer's own check. An empty list is
      // dropped from the message below, and the fan-out function treats a
      // message with no audience as addressed to the whole school -- so an
      // announcement meant for nobody must be stopped here, not narrowed.
      if (Array.isArray(audienceMembers) && audienceMembers.length === 0) {
        yield put(
          actions.setSendError(
            'announcement: no one is eligible to receive this -- nothing was sent.',
          ),
        );
        return;
      }

      yield call(deliverAnnouncement, {
        store,
        staffId,
        spaceSlug,
        domain,
        text,
        audienceMembers,
        audienceStatus,
        attachment,
      });
      yield put(actions.messageSent(Date.now()));
      return;
    }

    if (kind === SEND_KINDS.GROUP) {
      yield call(deliverGroup, {
        store,
        staffId,
        memberIds: recipients,
        spaceSlug,
        name: groupName,
        text,
        attachment,
      });
      yield put(actions.messageSent(Date.now()));
      return;
    }

    if (existingConversationId) {
      yield call(deliverTo, {
        store,
        staffId,
        spaceSlug,
        text,
        existingConversationId,
        replyTo,
        attachment,
        poll,
      });
    } else {
      // Each recipient gets their own 1:1 thread -- nobody learns who else
      // received it. Failures are collected rather than abandoning the rest,
      // so one bad recipient does not silently cancel everyone after them.
      // A photo for several people is uploaded once and shared: nothing
      // removes one thread's files on its own, so every copy stays valid,
      // and a broadcast to a whole school is not the same file uploaded a
      // few hundred times from one browser. A single recipient's photo goes
      // under their own thread instead, as a reply's does.
      const shared = !!attachment && recipients.length > 1;
      const sharedMedia = shared
        ? yield call(
            uploadChatMedia,
            `shared_${Date.now()}`,
            staffId,
            attachment,
          )
        : null;

      const failures = [];
      for (let i = 0; i < recipients.length; i++) {
        try {
          yield call(deliverTo, {
            store,
            memberId: recipients[i],
            staffId,
            spaceSlug,
            text,
            broadcast: kind === SEND_KINDS.BROADCAST,
            ...(shared ? { media: sharedMedia } : { attachment }),
          });
        } catch (e) {
          failures.push(`${recipients[i]}: ${e.message || String(e)}`);
        }
      }

      if (failures.length) {
        const summary =
          `Sent to ${recipients.length - failures.length} of ` +
          `${recipients.length}. Failed: ${failures.join('; ')}`;

        // Report BEFORE running diagnostics. setSendError is what clears
        // `sending`, and describeAuthState() does a Firestore read that can
        // hang after a permission failure -- reporting afterwards leaves the
        // Send button disabled with no way back.
        yield put(actions.setSendError(summary));
        const detail = yield call(describeAuthState);
        yield put(actions.setSendError(`${summary} (${detail})`));
        return;
      }
    }

    yield put(actions.messageSent(Date.now()));
  } catch (e) {
    // Naming the kind matters: the four send paths write very different
    // documents, and a rules rejection on one says nothing about the others.
    const base = `${kind || SEND_KINDS.CONVERSATION}: ${e.message ||
      String(e)}`;

    // Report BEFORE running diagnostics. setSendError is what clears
    // `sending`, and describeAuthState() does a Firestore read that can hang
    // after a permission failure -- reporting afterwards leaves the Send
    // button disabled for the rest of the session with no way back.
    yield put(actions.setSendError(base));

    // permission-denied covers three different situations that look
    // identical: no session, a session whose token has lost the staff claim,
    // and a genuine rules rejection. Name which one, or this points everyone
    // at the rules regardless of cause.
    const detail = yield call(describeAuthState);
    yield put(actions.setSendError(`${base} (${detail})`));
  }
}

/**
 * Withdraws one message that has already been posted.
 *
 * Deleting the document is the whole action -- the Cloud Functions in the BJJ
 * Members project pick it up from there (onAnnouncementDeleted removes the
 * per-member copies that were fanned out). Nothing else is written here.
 *
 * Only meaningful for announcements and broadcasts: an ordinary chat message
 * is part of a two-way conversation the student can see and answer, so
 * removing it half-way through would leave them reading a gap.
 */
/**
 * Changes the words of a message, for everyone. firestore.rules decides who
 * may: its sender; any program manager, for a program manager's message in a
 * chat shared with them; any staff member, for an announcement. editedAt is
 * what both clients show as "edited", and what the Cloud Function keys on to
 * update quotes of it, the thread's preview and -- for an announcement --
 * every member's delivered copy. Mirrors editMessage() in the app.
 */
/**
 * Records the viewer's choices in a poll, replacing any earlier vote; none
 * takes the vote back. A FieldPath, not a dotted string: a staff uid can
 * itself contain dots. firestore.rules lets a voter change only their own
 * entry, with options from the poll.
 */
export function* votePoll({ payload } = {}) {
  const store = getConversationStore();
  const { conversationId: id, messageId, voterId, choices } = payload || {};
  if (!store || !id || !messageId || !voterId) {
    return;
  }
  try {
    yield call(
      updateDoc,
      doc(
        store,
        CONVERSATIONS_COLLECTION,
        id,
        MESSAGES_SUBCOLLECTION,
        messageId,
      ),
      new FieldPath('votes', voterId),
      choices && choices.length ? choices : deleteField(),
    );
  } catch (e) {
    const detail = yield call(describeAuthState);
    yield put(
      actions.setSendError(
        `Your vote was not saved: ${e.message || String(e)} (${detail})`,
      ),
    );
  }
}

export function* editMessage({ payload } = {}) {
  const store = getConversationStore();
  const { conversationId: id, messageId, text } = payload || {};
  if (!store || !id || !messageId) {
    return;
  }
  try {
    yield call(
      updateDoc,
      doc(
        store,
        CONVERSATIONS_COLLECTION,
        id,
        MESSAGES_SUBCOLLECTION,
        messageId,
      ),
      {
        [MESSAGE_FIELDS.body]: (text || '').trim(),
        editedAt: serverTimestamp(),
      },
    );
  } catch (e) {
    const detail = yield call(describeAuthState);
    yield put(
      actions.setSendError(
        `The edit was not saved: ${e.message || String(e)} (${detail})`,
      ),
    );
  }
}

/**
 * Changes the words of one broadcast send for everyone it went to. A
 * broadcast is one thread per recipient (see deliverTo), so the send is the
 * message carrying its text in each of those threads; each is edited like any
 * message. firestore.rules allows it for the sender, and for any program
 * manager when the broadcast was sent by one (it is shared with them all).
 */
export function* editBroadcast({ payload } = {}) {
  const store = getConversationStore();
  const { conversationIds, previousText, text } = payload || {};
  if (!store || !conversationIds || !conversationIds.length || !text) {
    return;
  }
  try {
    for (const id of conversationIds) {
      const sent = yield call(
        getDocs,
        query(
          collection(
            store,
            CONVERSATIONS_COLLECTION,
            id,
            MESSAGES_SUBCOLLECTION,
          ),
          where(MESSAGE_FIELDS.body, '==', previousText || ''),
        ),
      );
      for (const message of sent.docs) {
        if (message.data().deleted) {
          continue;
        }
        yield call(updateDoc, message.ref, {
          [MESSAGE_FIELDS.body]: text.trim(),
          editedAt: serverTimestamp(),
        });
      }
    }
  } catch (e) {
    const detail = yield call(describeAuthState);
    yield put(
      actions.setDeleteError(
        `The broadcast was not fully updated: ${e.message ||
          String(e)} (${detail})`,
      ),
    );
  }
}

export function* deleteMessage({ payload } = {}) {
  const store = getConversationStore();
  const { conversationId: id, messageId, announcement } = payload || {};

  if (!store || !id || !messageId) {
    yield put(actions.setDeleteError('Cannot remove: nothing to remove.'));
    return;
  }

  yield put(actions.setDeleting(messageId));

  const ref = doc(
    store,
    CONVERSATIONS_COLLECTION,
    id,
    MESSAGES_SUBCOLLECTION,
    messageId,
  );

  try {
    if (announcement) {
      // Announcements come out entirely: deleting the post is what triggers
      // onAnnouncementDeleted, which withdraws every delivered copy. A
      // tombstone here would leave those copies in place.
      yield call(deleteDoc, ref);
    } else {
      // Everywhere else, leave a tombstone both clients render as "Message
      // deleted" -- the other person should see that something was removed
      // rather than the thread quietly changing shape. text is cleared in the
      // same write, which firestore.rules requires.
      // Mirrors deleteMessageForEveryone() in the app, including the preview
      // patch below -- both clients must leave the same trace or the list and
      // the thread will disagree about the same message.
      const before = yield call(getDoc, ref);
      yield call(updateDoc, ref, { deleted: true, text: '' });

      // The conversation caches lastMessage for the list to render directly.
      // Without patching it, the text just withdrawn keeps showing there --
      // the one place the other person is most likely to still read it.
      // Matched on timestamp and sender because that is all the cache carries.
      const data = before.exists() ? before.data() : null;
      const createdAt = data && data[MESSAGE_FIELDS.createdAt];
      const senderId = data && data[MESSAGE_FIELDS.senderId];
      if (createdAt && senderId) {
        try {
          const conversationRef = doc(store, CONVERSATIONS_COLLECTION, id);
          const snap = yield call(getDoc, conversationRef);
          const last =
            snap.exists() && snap.data()[CONVERSATION_FIELDS.lastMessage];
          if (
            last &&
            last[MESSAGE_FIELDS.senderId] === senderId &&
            last[MESSAGE_FIELDS.createdAt] &&
            last[MESSAGE_FIELDS.createdAt].isEqual &&
            last[MESSAGE_FIELDS.createdAt].isEqual(createdAt)
          ) {
            yield call(
              setDoc,
              conversationRef,
              {
                [CONVERSATION_FIELDS.lastMessage]: {
                  [MESSAGE_FIELDS.body]: DELETED_MESSAGE_TEXT,
                },
              },
              { merge: true },
            );
          }
        } catch (e) {
          // Best-effort, as in the app: the message itself is already
          // withdrawn, which is the part that matters. A stale preview is
          // wrong but is not a disclosure the thread still carries.
          console.warn('[conversations] preview patch failed', e);
        }
      }
    }
    // The snapshot listener updates the row on its own, so there is nothing
    // to do here beyond clearing the pending state.
    yield put(actions.setDeleting(null));
  } catch (e) {
    const detail = yield call(describeAuthState);
    yield put(actions.setDeleteError(`${e.message || String(e)} (${detail})`));
  }
}

/**
 * Removes a thread from THIS viewer's list only.
 *
 * Stamps their clearedAt and zeroes their unread badge, exactly as
 * clearMessageThreadForMe() does in the app. Everything up to now is hidden
 * from them and the thread drops out of their list -- until someone sends a
 * newer message, which brings it back with only the new messages showing. The
 * other participant sees no change at all.
 *
 * Deliberately not a delete: the conversation belongs to both sides, and one
 * person tidying their own list should not destroy the other's history.
 */
/**
 * Resets the viewer's unread count on a thread they have opened, and stamps
 * when. The count is kept by the Cloud Function (one increment per message,
 * to every recipient) and reset by whichever client shows the thread -- the
 * app's markConversationRead writes exactly this, so the two stay in step.
 * Written under the viewer's own key with merge: nothing here touches the
 * other side's count or anything else on the document.
 *
 * A failure is logged, not shown. A receipt that did not land is not worth a
 * banner, and the next open tries again.
 */
export function* markConversationRead({ payload } = {}) {
  yield* clearMemberFlag(payload || {});

  const store = getConversationStore();
  const { conversationId: id, viewerId } = payload || {};

  if (!store || !id || !viewerId) {
    return;
  }

  try {
    yield call(
      setDoc,
      doc(store, CONVERSATIONS_COLLECTION, id),
      {
        [CONVERSATION_FIELDS.participantsMeta]: {
          [viewerId]: {
            unreadCount: 0,
            lastReadAt: serverTimestamp(),
            dismissedAt: serverTimestamp(),
          },
        },
      },
      { merge: true },
    );
  } catch (e) {
    console.warn('[conversations] could not mark thread read', id, e);
  }
}

export function* clearConversation({ payload } = {}) {
  const store = getConversationStore();
  const { conversationId: id, viewerId } = payload || {};

  if (!store || !id || !viewerId) {
    yield put(actions.setDeleteError('Cannot remove: nothing to remove.'));
    return;
  }

  try {
    yield call(
      setDoc,
      doc(store, CONVERSATIONS_COLLECTION, id),
      {
        [CONVERSATION_FIELDS.participantsMeta]: {
          [viewerId]: { clearedAt: serverTimestamp(), unreadCount: 0 },
        },
      },
      { merge: true },
    );
  } catch (e) {
    const detail = yield call(describeAuthState);
    yield put(actions.setDeleteError(`${e.message || String(e)} (${detail})`));
  }
}

/**
 * Removes a broadcast outright.
 *
 * A broadcast is a thread rather than a single post, and its cached
 * lastMessage carries no id -- so there is nothing to target the way a normal
 * message delete does. Every message in the thread is deleted instead, which
 * is what "delete the broadcast" means: it was one-way, so there is no
 * conversation to leave coherent.
 *
 * The conversation document itself stays: no rule permits deleting one, and
 * an empty thread is harmless once its content is gone.
 */
// Firestore caps a batch at 500 writes.
const DELETE_BATCH = 400;

/**
 * Removes a thread outright: every message, then the conversation document,
 * so it vanishes from every participant's list in the app and the portal
 * alike. A clean-up tool, not a tombstone -- nothing is left to say it was
 * there. staffMayRemoveThread() in firestore.rules decides who may.
 *
 * Messages go first because their rule reads the parent document to decide;
 * delete the parent first and every message delete would be refused.
 */
export function* deleteConversation({ payload } = {}) {
  const store = getConversationStore();
  const { conversationId: id } = payload || {};

  if (!store || !id) {
    yield put(actions.setDeleteError('Cannot delete: nothing to delete.'));
    return;
  }

  yield put(actions.setDeleting(id));

  try {
    const snap = yield call(
      getDocs,
      collection(store, CONVERSATIONS_COLLECTION, id, MESSAGES_SUBCOLLECTION),
    );

    for (let i = 0; i < snap.docs.length; i += DELETE_BATCH) {
      const batch = writeBatch(store);
      snap.docs.slice(i, i + DELETE_BATCH).forEach(d => batch.delete(d.ref));
      yield call([batch, batch.commit]);
    }

    yield call(deleteDoc, doc(store, CONVERSATIONS_COLLECTION, id));

    yield put(actions.setDeleting(null));
  } catch (e) {
    const detail = yield call(describeAuthState);
    yield put(actions.setDeleteError(`${e.message || String(e)} (${detail})`));
  }
}

/**
 * Viewing a member's chat clears the orange flag on their record, as opening
 * their profile does. Their own one-to-one or announcement reply only.
 */
function* clearMemberFlag({ conversationId: id, viewerId }) {
  const thread = yield select(state =>
    state.member.conversations.data.toArray().find(c => c.id === id),
  );
  if (!thread || thread.isGroup || thread.isBroadcast) {
    return;
  }
  const allMembers = yield select(state => state.member.members.allMembers);
  const memberItem = allMembers.find(
    m =>
      m.id !== viewerId &&
      ((thread.participantIds || []).includes(m.id) ||
        thread.announcementMember === m.id),
  );
  if (!memberItem) {
    return;
  }
  // A flag the chat raised is cleared even if the list has not caught up
  // with it yet: the app marks it before it sets the flag.
  const fromChat = yield call(isChatFlag, memberItem.id);
  if (fromChat) {
    yield call(clearChatFlag, memberItem.id);
  } else if (memberItem.values['Is New Reply Received'] !== 'true') {
    return;
  }
  // Set first, as the profile does: the lists redraw from it, and it stops a
  // second write.
  memberItem.values['Is New Reply Received'] = 'false';
  yield put(
    memberActions.updateMember({
      id: memberItem.id,
      memberItem,
      values: { 'Is New Reply Received': 'false' },
      allMembers,
    }),
  );
}

/**
 * Acknowledging a member's orange flag marks their chat read for this viewer
 * and takes it off the Send page's inbox. It stays on the Messages page and
 * the member's profile, and a newer message brings it back to the inbox. Only
 * their own one-to-one and announcement reply -- never a group or broadcast,
 * which involve others.
 */
export function* dismissFlaggedThreads({ payload } = {}) {
  const { id: memberId, values } = payload || {};
  // Only the flag being cleared on its own, not a profile save that happens
  // to carry it.
  if (
    !values ||
    Object.keys(values).length !== 1 ||
    String(values['Is New Reply Received']) !== 'false'
  ) {
    return;
  }

  let viewerId = getSignedInUid();
  const findThreads = list =>
    list.filter(
      c =>
        !c.isGroup &&
        !c.isBroadcast &&
        !c.isAnnouncementThread &&
        !!viewerId &&
        (c.id === conversationId(memberId, viewerId) ||
          c.announcementMember === memberId ||
          (c.isSharedOneToOne && (c.pmCore || []).includes(memberId))),
    );

  let threads = findThreads(
    yield select(state => state.member.conversations.data.toArray()),
  );
  if (threads.length === 0) {
    // The profile may still be loading its list.
    yield take(types.SET_CONVERSATIONS);
    viewerId = getSignedInUid();
    threads = findThreads(
      yield select(state => state.member.conversations.data.toArray()),
    );
  }

  for (let i = 0; i < threads.length; i++) {
    yield call(markConversationRead, {
      payload: { conversationId: threads[i].id, viewerId },
    });
  }
}

export function* watchConversations() {
  // takeEvery: an unrelated member save must not cancel one still waiting.
  yield takeEvery(memberTypes.UPDATE_MEMBER, dismissFlaggedThreads);
  // takeLatest: a new subscription cancels the previous one, whose finally
  // block closes its channel. Every page that shows conversations subscribes
  // on mount, so takeEvery left a listener behind on each visit.
  //
  // A subscription also ends when the page that wanted it is left: each
  // watcher races its channel against the matching UNSUBSCRIBE, which the
  // four pages dispatch on unmount. Nothing here holds a listener open for
  // a screen nobody is on.
  yield takeLatest(types.SUBSCRIBE_CONVERSATIONS, watchConversationSnapshots);
  // Same action, second listener: the announcement thread is fetched by id
  // because no participant query can reach it.
  yield takeLatest(types.SUBSCRIBE_CONVERSATIONS, watchAnnouncementThread);
  yield takeLatest(types.SUBSCRIBE_MESSAGES, watchMessageSnapshots);
  yield takeEvery(types.SEND_MESSAGE, sendMessage);
  yield takeEvery(types.EDIT_MESSAGE, editMessage);
  yield takeEvery(types.VOTE_POLL, votePoll);
  yield takeEvery(types.EDIT_BROADCAST, editBroadcast);
  yield takeEvery(types.DELETE_MESSAGE, deleteMessage);
  yield takeEvery(types.MARK_CONVERSATION_READ, markConversationRead);
  yield takeEvery(types.CLEAR_CONVERSATION, clearConversation);
  yield takeEvery(types.DELETE_CONVERSATION, deleteConversation);
}
