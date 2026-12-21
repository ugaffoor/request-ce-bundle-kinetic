import React, { Component } from 'react';
import { connect } from 'react-redux';
import { compose, lifecycle } from 'recompose';
import moment from 'moment';
import ReactSpinner from 'react16-spinjs';
import { ReactComponent as Flag } from '../../images/flag.svg';
import { KappNavLink as NavLink } from 'common';
import { StatusMessagesContainer } from '../StatusMessages';
import { confirm } from '../helpers/Confirmation';
import { prepareChatMedia } from '../../lib/chatMedia';
import { actions as conversationActions } from '../../redux/modules/conversations';
import { actions as memberActions } from '../../redux/modules/members';
import {
  canUseConversations,
  noConversationsAccessMessage,
} from '../../lib/conversationAccess';
import { initialiseFirebase } from '../../lib/firebase';
import {
  sharedOneToOneWith,
  subscribeProgramManagerIds,
} from '../../lib/programManagers';
import {
  ensureFirebaseSignIn,
  getSignedInUid,
  identityKey,
  FRANCHISE_DOMAIN,
} from '../../lib/firebaseAuth';
import {
  indexMembersById,
  participantName,
  pollPreview,
  nextPollChoices,
  conversationTitle,
  lastMessageSenderLabel,
  isConversationCleared,
  isConversationDismissed,
  ANNOUNCEMENT_REMOVED_TEXT,
  DELETED_MESSAGE_TEXT,
  matchesConversationKind,
  needsReply,
  isUnread,
  participantPhoto,
  participantInitials,
  quotedMediaLabel,
  replyRefFor,
  isTinyChampion,
  billingOwnerIdOf,
  MAX_LISTED_PARTICIPANTS,
  participantCountLabel,
  conversationId,
  billingOwnerIds,
  involvesBillingOwner,
  CONVERSATION_KINDS,
  CONVERSATION_KIND_LABELS,
  SHARED_ONE_TO_ONE_LABEL,
} from '../../lib/conversationSchema';

const mapStateToProps = state => ({
  conversations: state.member.conversations.data,
  loading: state.member.conversations.loading,
  error: state.member.conversations.error,
  messages: state.member.conversations.messages,
  messagesLoading: state.member.conversations.messagesLoading,
  messagesError: state.member.conversations.messagesError,
  allMembers: state.member.members.allMembers,
  membersLoading: state.member.members.membersLoading,
  profile: state.member.app.profile,
  spaceSlug: state.member.app.spaceSlug,
  space: state.member.app.space,
  sending: state.member.conversations.sending,
  sendError: state.member.conversations.sendError,
  deletingId: state.member.conversations.deletingId,
  deleteError: state.member.conversations.deleteError,
});

const mapDispatchToProps = {
  subscribeConversations: conversationActions.subscribeConversations,
  subscribeMessages: conversationActions.subscribeMessages,
  unsubscribeMessages: conversationActions.unsubscribeMessages,
  setConversationsError: conversationActions.setConversationsError,
  sendMessage: conversationActions.sendMessage,
  deleteMessage: conversationActions.deleteMessage,
  editMessage: conversationActions.editMessage,
  votePoll: conversationActions.votePoll,
  markConversationRead: conversationActions.markConversationRead,
  clearConversation: conversationActions.clearConversation,
  deleteConversation: conversationActions.deleteConversation,
  fetchMembers: memberActions.fetchMembers,
};

const when = date => (date ? moment(date).format('D MMM YYYY, h:mm a') : '');

// A stable colour per person, so someone keeps the same tone from one visit
// to the next rather than changing whenever the list is reordered. Six is
// enough variety for a list to be scannable without two rows colliding often.
const AVATAR_TONES = 6;

const toneOf = seed => {
  const text = String(seed || '');
  let sum = 0;
  for (let index = 0; index < text.length; index += 1) {
    sum += text.charCodeAt(index);
  }
  return sum % AVATAR_TONES;
};

// Inside a thread the day is shown once, as a separator, so each message
// carries only its time.
const timeOf = date => (date ? moment(date).format('h:mm a') : '');

// The calendar day a message belongs to, for deciding where separators go.
const dayKey = date => (date ? moment(date).format('YYYY-MM-DD') : '');

// What a separator says. Recent days by name, older ones by date; the year
// only once it is not this year, since it is noise otherwise.
const dayLabel = date =>
  moment(date).calendar(null, {
    sameDay: '[Today]',
    lastDay: '[Yesterday]',
    lastWeek: 'dddd',
    sameElse: moment(date).isSame(moment(), 'year')
      ? 'dddd, D MMMM'
      : 'D MMMM YYYY',
  });

const routeConversationId = props =>
  (props.match && props.match.params && props.match.params.conversationId) ||
  null;

// The member this page is about, when it is about one: from the route when
// reached by URL, or passed straight in when shown inside the profile's
// Message pop-up. A member rather than a thread, because the thread may not
// exist yet.
const routeMemberId = props =>
  props.memberId ||
  (props.match && props.match.params && props.match.params.memberId) ||
  null;

// Focusing a chat: the others fade (match .conversation-fade in _send.scss),
// then the chosen one slides to the top.
const FOCUS_FADE_MS = 200;
// The most options a poll may have -- firestore.rules allows 12.
const POLL_MAX_OPTIONS = 12;
const FOCUS_SLIDE_MS = 300;

export class Conversations extends Component {
  constructor(props) {
    super(props);
    // Arriving from a Send tab link opens that thread straight away rather
    // than dropping the user on "select a conversation".
    this.state = {
      selectedId: routeConversationId(props),
      // Set by clicking a thread in the list: the list then shows only that
      // thread until the X, or a click anywhere outside it, lifts it.
      focused: false,
      // The other chats fading out, just before focused is set.
      focusing: false,
      reply: '',
      kind: CONVERSATION_KINDS.ALL,
      search: '',
      // Narrow the list to threads with someone who pays -- for themselves
      // or for others.
      billingOwnersOnly: false,
      // Sends the server rejected. Kept locally because a failed write never
      // reaches Firestore, so the snapshot listener will never return it --
      // without this the message would just vanish on failure.
      failed: [],
      // The send in flight. Held here rather than in an instance field so it
      // can be shown in the thread while it travels: the text leaves the box
      // the moment Send is pressed, and a bubble marked "Sending" stands in
      // until the listener returns the real message.
      pending: null,
      // The message the next send answers, picked with a message's Reply.
      replyingTo: null,
      // A photo or GIF picked for the next send, ready to upload, and what
      // went wrong picking one.
      attachment: null,
      attachmentError: null,
      preparingAttachment: false,
      // A poll being written in place of the reply box: { question, options,
      // multiple }. Staff only -- the portal is staff only.
      pollDraft: null,
      // The poll whose voters are listed under its options.
      pollVotesShown: null,
      // Member photos that would not load, by address, so their row shows
      // initials instead of a broken image. Kept for the page's life: a photo
      // that failed once is not retried on every render.
      brokenPhotos: {},
      // The thread whose full participant list is showing, when it has too
      // many people to list by default. Cleared whenever a thread is opened,
      // so every one starts as just a number.
      participantsShownFor: null,
      // A 1:1 opened from a member's profile before any message exists. The
      // thread is created on the first send; until then there is nothing in
      // Firestore to listen to, so the page renders the empty thread itself.
      draftMemberId: null,
      // The message being edited: the reply box holds its words until saved
      // (sendReply) or cancelled.
      editing: null,
      // The school's program managers -- who may edit or delete the team's
      // messages in a chat shared with them (see sentByTheTeam).
      programManagerIds: new Set(),
    };
  }

  componentWillUnmount() {
    clearTimeout(this.focusTimer);
    document.removeEventListener('click', this.leaveFocusOnOutsideClick);
    if (this.stopProgramManagers) {
      this.stopProgramManagers();
      this.stopProgramManagers = null;
    }
  }

  /**
   * Resolves the member named in the route to a thread, once the list has
   * loaded and Firebase has signed in -- the thread id depends on the
   * signed-in uid. Opens the existing thread if there is one, otherwise a
   * draft that the first send will turn into a thread. Runs once.
   */
  openRoutedMember() {
    const memberId = routeMemberId(this.props);
    const viewerId = getSignedInUid();
    if (
      !memberId ||
      this.routedMemberOpened ||
      this.props.loading ||
      !viewerId ||
      this.props.allMembers.length === 0
    ) {
      return;
    }
    this.routedMemberOpened = true;

    const member = this.props.allMembers.find(m => m.id === memberId);
    if (!member) {
      return;
    }

    // Their own thread with this viewer, else a one-to-one of theirs shared
    // with the program managers (a colleague's chat with them -- see
    // lib/programManagers.js), else a draft the first send will create.
    const id = conversationId(member.id, viewerId);
    const all = this.props.conversations.toArray();
    const existing =
      all.find(conversation => conversation.id === id) ||
      sharedOneToOneWith(all, member.id);

    if (existing) {
      this.openConversation(existing.id);
    } else {
      this.setState({
        selectedId: id,
        draftMemberId: member.id,
        reply: '',
        failed: [],
      });
    }
  }

  componentDidMount() {
    document.addEventListener('click', this.leaveFocusOnOutsideClick);
    if (this.state.selectedId) {
      this.props.subscribeMessages({ conversationId: this.state.selectedId });
    }
    // Opened here rather than as the initial state, so it is marked as read.
    if (this.props.conversationId) {
      this.openConversation(this.props.conversationId);
    }
    this.openRoutedMember();
    this.readOpenThread();
  }

  /**
   * Brings the end of the thread into view. After paint, because the message
   * that triggered this has only just been added to the DOM.
   */
  scrollToNewest() {
    window.requestAnimationFrame(() => {
      if (!this.threadEnd) {
        return;
      }
      const thread = this.threadEnd.parentNode;
      if (this.props.embedded || thread.scrollHeight > thread.clientHeight) {
        // A thread with its own scrollbar: scrollIntoView would also scroll
        // the pop-up or the page.
        thread.scrollTop = thread.scrollHeight;
      } else {
        this.threadEnd.scrollIntoView({ block: 'end' });
      }
    });
  }

  componentDidUpdate(prevProps, prevState) {
    // The others have faded and gone: slide the chosen chat from where it
    // was up to the top, where it now sits.
    if (this.focusItem && this.state.focused && !prevState.focused) {
      const item = this.focusItem;
      const delta = this.focusFrom - item.getBoundingClientRect().top;
      this.focusItem = null;
      if (delta) {
        item.style.transition = 'none';
        item.style.transform = `translateY(${delta}px)`;
        // Reflow, so the start position takes before the transition does.
        item.getBoundingClientRect();
        item.style.transition = `transform ${FOCUS_SLIDE_MS}ms ease`;
        item.style.transform = '';
      }
    }

    if (
      !this.stopProgramManagers &&
      this.props.spaceSlug &&
      !this.props.loading
    ) {
      this.stopProgramManagers = subscribeProgramManagerIds(
        this.props.spaceSlug,
        ids => this.setState({ programManagerIds: ids }),
      );
    }
    // The list and the roster arrive on their own listeners, at different
    // times; try again whenever either changes until the member is resolved.
    if (
      this.props.loading !== prevProps.loading ||
      this.props.allMembers !== prevProps.allMembers
    ) {
      this.openRoutedMember();
    }

    // The first send into a draft created the thread: the list listener has
    // now returned it, so switch to following it like any other. Not before
    // the send ends: the list shows the thread from the local cache before the
    // server has it, and the rules refuse to read messages of a missing thread.
    if (
      this.state.draftMemberId &&
      !this.props.sending &&
      this.getSelectedConversation()
    ) {
      this.setState({ draftMemberId: null });
      this.props.subscribeMessages({ conversationId: this.state.selectedId });
    }

    // Following a second link while already on this page changes the route
    // param without remounting, so the thread has to be re-opened here.
    const id = routeConversationId(this.props);
    if (id && id !== routeConversationId(prevProps)) {
      this.openConversation(id);
    }

    // The same for a member link -- the "Message <parent>" way out of a Tiny
    // Champion's thread lands on this page again with a different member.
    // The once-only latch is reset so the new member is resolved afresh.
    if (routeMemberId(this.props) !== routeMemberId(prevProps)) {
      this.routedMemberOpened = false;
      this.openRoutedMember();
    }

    // Keep the newest message in view. Triggered by the thread changing or a
    // message being added -- keyed on the last message's id rather than the
    // array, so a delete or an edit part-way up does not yank the view to
    // the bottom while someone is reading.
    const last = this.props.messages.last();
    const prevLast = prevProps.messages.last();
    if (
      this.state.selectedId !== prevState.selectedId ||
      (last && (!prevLast || last.id !== prevLast.id)) ||
      // The pending bubble is new content at the end of the thread, so it is
      // brought into view like any arriving message.
      (this.state.pending && !prevState.pending)
    ) {
      this.scrollToNewest();
    }

    this.readOpenThread();

    // The send has resolved, one way or the other: the pending bubble has
    // done its job and goes, either becoming a failure or giving way to the
    // real message the listener is about to return.
    if (prevProps.sending && !this.props.sending) {
      const pending = this.state.pending;
      if (this.props.sendError && pending) {
        // Show the attempt in the thread marked as failed, rather than
        // leaving no trace that it was tried.
        this.setState(state => ({
          pending: null,
          failed: state.failed.concat({
            id: `failed-${Date.now()}`,
            text: pending.text,
            createdAt: pending.createdAt,
            replyTo: pending.replyTo,
            previewUrl: pending.previewUrl,
          }),
        }));
      } else if (pending) {
        this.setState({ pending: null });
      }
    }
  }

  /**
   * Tells the server this viewer has seen the thread. Under the viewer's own
   * uid -- the same key the count was incremented under -- so the write
   * lands where the badge reads from.
   */
  markRead(conversation) {
    const viewerId = this.viewerParticipantId();
    if (!viewerId) {
      return;
    }
    this.props.markConversationRead({
      conversationId: conversation.id,
      viewerId,
    });
  }

  /**
   * Showing a thread reads it and takes it off the Send page's inbox: on
   * opening, however it was opened, and again for each message that lands (or
   * is sent) while it is open. Keyed on what has arrived, so it never writes
   * on a render where nothing changed.
   */
  readOpenThread() {
    const selected = this.getSelectedConversation();
    if (!selected || !this.viewerParticipantId()) {
      return;
    }
    const at = selected.updatedAt ? selected.updatedAt.getTime() : 0;
    const key = `${selected.id}|${selected.unreadCount}|${at}`;
    if (key === this.readKey) {
      return;
    }
    this.readKey = key;
    this.markRead(selected);
  }

  openConversation(conversationId) {
    // Reopening a thread reads it again.
    this.readKey = null;
    // Drop any half-typed reply when moving to a different thread, so it
    // cannot be sent to the wrong person. Failed sends are cleared too --
    // they belong to the thread that was open when they failed.
    this.setState({
      selectedId: conversationId,
      draftMemberId: null,
      reply: '',
      failed: [],
      pending: null,
      replyingTo: null,
      attachment: null,
      attachmentError: null,
      participantsShownFor: null,
      pollDraft: null,
    });
    this.props.subscribeMessages({ conversationId });
  }

  getSelectedConversation() {
    return this.props.conversations
      .toArray()
      .find(conversation => conversation.id === this.state.selectedId);
  }

  /**
   * The Tiny Champion this thread would message directly, or null.
   *
   * Safeguarding: a Tiny Champion is not put in a private conversation with
   * staff; they are contacted through whoever pays for them. The composer
   * refuses to start one, but a thread can still be reached here -- opened
   * from the child's profile as a draft, or an existing 1:1 from before the
   * rule -- and firestore.rules lets staff through, so this is the only
   * check on the reply path. Only a 1:1 is refused: groups, broadcasts and
   * announcements may include them, the same policy as the composer.
   */
  blockedTinyChampion() {
    const conversation = this.getSelectedConversation();
    const otherId = conversation
      ? !conversation.isGroup &&
        !conversation.isBroadcast &&
        !conversation.isAnnouncement &&
        conversation.otherParticipantId
      : this.state.draftMemberId;
    if (!otherId) {
      return null;
    }
    const member = this.getMembersById()[otherId];
    return isTinyChampion(member) ? member : null;
  }

  /**
   * Moves the typed text out of the box and into the thread as a message
   * being sent. Held in state so the failure handler can show what was
   * attempted, and so the thread can show it travelling rather than the
   * text sitting in a greyed-out box with only the button saying anything.
   */
  beginPending(text, replyTo, attachment) {
    this.setState({
      reply: '',
      replyingTo: null,
      attachment: null,
      attachmentError: null,
      pending: {
        id: `pending-${Date.now()}`,
        text,
        createdAt: new Date(),
        replyTo: replyTo || null,
        // The picked file itself, shown until the uploaded copy comes back.
        previewUrl: attachment ? attachment.previewUrl : null,
      },
    });
  }

  /**
   * A photo or GIF chosen from the file picker. Checked and shrunk straight
   * away, so a file that cannot be sent says so now rather than on Send.
   */
  pickAttachment = async event => {
    const file = event.target.files && event.target.files[0];
    // Cleared so picking the same file again after removing it still fires.
    event.target.value = '';
    if (!file) {
      return;
    }

    this.setState({ preparingAttachment: true, attachmentError: null });
    try {
      const attachment = await prepareChatMedia(file);
      this.discardAttachment();
      this.setState({ attachment, preparingAttachment: false });
    } catch (e) {
      this.setState({
        preparingAttachment: false,
        attachmentError: e.message || 'That file could not be attached.',
      });
    }
  };

  /**
   * Drops the picked photo before it is sent, and frees the copy the browser
   * holds for its preview. After sending, the preview stays alive: the
   * pending or failed bubble is still showing it.
   */
  discardAttachment = () => {
    const attachment = this.state.attachment;
    if (attachment && attachment.previewUrl) {
      URL.revokeObjectURL(attachment.previewUrl);
    }
    this.setState({ attachment: null });
  };

  /**
   * Picks the message the next send answers, and puts the cursor in the box
   * so the reply can be typed straight away.
   */
  startReply(message) {
    this.setState({ replyingTo: message });
    if (this.replyBox) {
      this.replyBox.focus();
    }
  }

  /**
   * Whether this thread has a box to answer in -- the only place a message
   * can be replied to. The same cases renderComposer shuts: a one-way
   * broadcast, and a Tiny Champion's private thread.
   */
  canComposeIn(conversation) {
    return (
      !!conversation && !conversation.isBroadcast && !this.blockedTinyChampion()
    );
  }

  sendReply = () => {
    const conversation = this.getSelectedConversation();
    const username = this.props.profile && this.props.profile.username;
    const text = this.state.reply.trim();

    // Saving an edit rather than sending. Empty only where a photo still
    // carries the message (firestore.rules agrees).
    if (this.state.editing && conversation) {
      const target = this.state.editing;
      if (!text && !target.mediaKind) {
        return;
      }
      this.props.editMessage({
        conversationId: conversation.id,
        messageId: target.id,
        text,
      });
      this.setState({ editing: null, reply: '' });
      return;
    }

    // Repeated from renderComposer, which is what hides the box, so the send
    // path is safe on its own rather than relying on the UI never offering it.
    if (this.blockedTinyChampion()) {
      return;
    }

    // A draft has no thread yet. Leaving conversationId out lets the saga
    // derive the pair id and create the thread document on this first send.
    if (!conversation && this.state.draftMemberId) {
      const attachment = this.state.attachment;
      if (!username || !this.props.spaceSlug || (!text && !attachment)) {
        return;
      }
      this.beginPending(text, null, attachment);
      this.props.sendMessage({
        memberId: this.state.draftMemberId,
        staffId: getSignedInUid(),
        spaceSlug: this.props.spaceSlug,
        text,
        ...(attachment ? { attachment } : {}),
      });
      return;
    }

    // isBroadcast is also checked in renderComposer, which is what actually
    // hides the box. Repeated here so the send path is safe on its own
    // rather than relying on the UI never offering it.
    const attachment = this.state.attachment;
    if (
      !conversation ||
      conversation.isBroadcast ||
      !username ||
      !this.props.spaceSlug ||
      (!text && !attachment)
    ) {
      return;
    }

    const replyTo = this.state.replyingTo
      ? replyRefFor(this.state.replyingTo)
      : null;
    this.beginPending(text, replyTo, attachment);

    this.props.sendMessage({
      // Send into the thread that is actually open. Without this the saga
      // derives an id from the pair, which for a member who has been
      // broadcast to resolves to their broadcast thread instead.
      conversationId: conversation.id,
      // The student side of this thread -- normaliseConversation resolved it
      // by excluding the signed-in staff member.
      memberId: conversation.otherParticipantId,
      // firestore.rules requires senderId == request.auth.uid, so this must
      // be the signed-in uid rather than a derived staff id.
      staffId: getSignedInUid(),
      spaceSlug: this.props.spaceSlug,
      text,
      ...(replyTo ? { replyTo } : {}),
      ...(attachment ? { attachment } : {}),
    });
  };

  /**
   * Where a poll may be posted: a group chat the viewer is in (firestore.rules
   * pollAllowed says the same). Not a reply to an announcement, where staff
   * are not participants and could not vote.
   */
  canPollIn(conversation) {
    return (
      !!conversation &&
      !!conversation.isGroup &&
      !conversation.isBroadcast &&
      !conversation.isAnnouncement &&
      !conversation.isAnnouncementThread &&
      !conversation.isAnnouncementReply &&
      (conversation.participantIds || []).includes(getSignedInUid())
    );
  }

  setPollDraft(change) {
    this.setState(state => ({
      pollDraft: { ...state.pollDraft, ...change },
    }));
  }

  // Like WhatsApp: typing in the last option opens a new empty one, up to 12.
  setPollOption(index, value) {
    const options = this.state.pollDraft.options.slice();
    options[index] = value;
    if (
      index === options.length - 1 &&
      value.trim() !== '' &&
      options.length < POLL_MAX_OPTIONS
    ) {
      options.push('');
    }
    this.setPollDraft({ options });
  }

  removePollOption(index) {
    const options = this.state.pollDraft.options.filter((o, i) => i !== index);
    this.setPollDraft({
      options: options.length < 2 ? options.concat('') : options,
    });
  }

  // What would be sent: the question and the filled-in options, trimmed and
  // without repeats (votes are stored as option text, so each must differ).
  pollToSend() {
    const draft = this.state.pollDraft;
    const question = draft.question.trim();
    const options = draft.options
      .map(o => o.trim())
      .filter((o, i, all) => o !== '' && all.indexOf(o) === i);
    return { question, options, multiple: draft.multiple };
  }

  sendPoll = () => {
    const conversation = this.getSelectedConversation();
    const poll = this.pollToSend();
    if (
      !this.canPollIn(conversation) ||
      !poll.question ||
      poll.options.length < 2 ||
      !this.props.spaceSlug
    ) {
      return;
    }
    const text = pollPreview(poll.question);
    this.beginPending(text, null, null);
    this.setState({ pollDraft: null });
    this.props.sendMessage({
      conversationId: conversation.id,
      memberId: conversation.otherParticipantId,
      staffId: getSignedInUid(),
      spaceSlug: this.props.spaceSlug,
      text,
      poll,
    });
  };

  renderPollEditor() {
    const draft = this.state.pollDraft;
    const ready = this.pollToSend();
    const canSend =
      !this.props.sending && !!ready.question && ready.options.length >= 2;
    return (
      <div className="form-group mt-3 poll-editor">
        <label htmlFor="poll-question">Create poll</label>
        <input
          id="poll-question"
          className="form-control"
          placeholder="Ask a question"
          maxLength={300}
          value={draft.question}
          onChange={e => this.setPollDraft({ question: e.target.value })}
        />
        <div className="mt-2">
          <small className="text-muted">Options</small>
          {draft.options.map((option, index) => (
            <div key={index} className="d-flex align-items-center mt-1">
              <input
                className="form-control form-control-sm"
                placeholder={`Option ${index + 1}`}
                aria-label={`Option ${index + 1}`}
                maxLength={100}
                value={option}
                onChange={e => this.setPollOption(index, e.target.value)}
              />
              {draft.options.length > 2 && (
                <button
                  type="button"
                  className="close ml-2"
                  aria-label={`Remove option ${index + 1}`}
                  title="Remove option"
                  onClick={() => this.removePollOption(index)}
                >
                  <span aria-hidden="true">&times;</span>
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="form-check mt-2">
          <input
            id="poll-multiple"
            type="checkbox"
            className="form-check-input"
            checked={draft.multiple}
            onChange={e => this.setPollDraft({ multiple: e.target.checked })}
          />
          <label className="form-check-label" htmlFor="poll-multiple">
            Allow multiple answers
          </label>
        </div>
        {this.props.sendError && (
          <div className="alert alert-danger mt-2">
            <strong>Poll not sent.</strong>
            <div>{this.props.sendError}</div>
          </div>
        )}
        <div className="composer-actions mt-2">
          <button
            type="button"
            className="btn btn-outline-secondary mr-2"
            onClick={() => this.setState({ pollDraft: null })}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSend}
            onClick={this.sendPoll}
          >
            {this.props.sending ? 'Sending...' : 'Send poll'}
          </button>
        </div>
      </div>
    );
  }

  /**
   * A poll in the thread, drawn as WhatsApp draws one: the question, each
   * option with its count and a bar for its share of the voters, and the
   * viewer's own choices ticked. Clicking an option votes; clicking it again
   * takes the vote back. "View votes" names who chose what.
   */
  renderPoll(conversation, message, membersById) {
    const { poll } = message;
    const votes = message.votes || {};
    const viewerId = getSignedInUid();
    const votersFor = option =>
      Object.keys(votes).filter(id => (votes[id] || []).includes(option));
    const voterCount = Object.keys(votes).filter(
      id => (votes[id] || []).length > 0,
    ).length;
    const mineNow = (viewerId && votes[viewerId]) || [];
    // firestore.rules: only the thread's participants may vote.
    const canVote =
      !!viewerId &&
      !!conversation &&
      (conversation.participantIds || []).includes(viewerId);
    const shown = this.state.pollVotesShown === message.id;
    const nameOf = id =>
      id === viewerId ? 'You' : participantName(id, membersById);

    return (
      <div className="poll">
        <div className="poll__question">{poll.question}</div>
        <small className="poll__hint">
          {poll.multiple ? 'Select one or more' : 'Select one'}
        </small>
        <ul className="list-unstyled poll__options">
          {poll.options.map(option => {
            const voters = votersFor(option);
            const chosen = mineNow.includes(option);
            const share = voterCount ? voters.length / voterCount : 0;
            const mark = poll.multiple
              ? chosen
                ? 'fa-check-square'
                : 'fa-square-o'
              : chosen
                ? 'fa-dot-circle-o'
                : 'fa-circle-o';
            return (
              <li key={option}>
                <button
                  type="button"
                  className="poll__option"
                  aria-pressed={chosen}
                  disabled={!canVote}
                  onClick={() =>
                    this.props.votePoll({
                      conversationId: conversation.id,
                      messageId: message.id,
                      voterId: viewerId,
                      choices: nextPollChoices(poll, mineNow, option),
                    })
                  }
                >
                  <i className={`fa fa-fw ${mark}`} aria-hidden="true" />
                  <span className="poll__option-text">{option}</span>
                  <span className="poll__count">{voters.length}</span>
                  <span className="poll__track" aria-hidden="true">
                    <span
                      className="poll__bar"
                      style={{ width: `${Math.round(share * 100)}%` }}
                    />
                  </span>
                </button>
                {shown &&
                  voters.length > 0 && (
                    <small className="poll__voters">
                      {voters.map(nameOf).join(', ')}
                    </small>
                  )}
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          className="btn btn-link btn-sm p-0 poll__view"
          onClick={() =>
            this.setState({ pollVotesShown: shown ? null : message.id })
          }
        >
          {shown ? 'Hide votes' : 'View votes'}
        </button>
      </div>
    );
  }

  renderComposer() {
    const conversation = this.getSelectedConversation();
    if (!conversation && !this.state.draftMemberId) {
      return null;
    }

    // A broadcast is one-way by design: the same message sent to several
    // members in separate threads, so no recipient learns who else received
    // it. firestore.rules enforces that -- broadcastWritable() permits a write
    // only from broadcastSender.
    //
    // The recipient does see it as a broadcast: the BJJ Members app hides
    // staffBroadcast threads from Messages (MessagesScreen) and surfaces them
    // as a "New broadcast" notification and in BroadcastInboxScreen instead.
    //
    // Announcements are the other feature and are NOT restricted here: a
    // student can reply to one and staff can answer back.
    if (conversation && conversation.isBroadcast) {
      return (
        <p className="text-muted mt-3">
          <small>
            This is a broadcast &mdash; a one-way message, so it cannot be
            replied to. Start a new message to contact this person directly.
          </small>
        </p>
      );
    }

    const tiny = this.blockedTinyChampion();
    if (tiny) {
      return this.renderTinyChampionNotice(tiny);
    }

    if (this.state.pollDraft) {
      return this.renderPollEditor();
    }

    // Words, a photo, or both -- but not while a photo is still being read.
    const canSend =
      !this.props.sending &&
      !this.state.preparingAttachment &&
      (this.state.reply.trim() !== '' || !!this.state.attachment);

    return (
      <div className="form-group mt-3">
        <label htmlFor="conversation-reply">
          {this.state.editing ? 'Edit message' : 'Reply'}
        </label>
        {this.state.editing && (
          <div className="composer-reply">
            <div className="composer-reply__quote">
              <small className="text-muted">
                {this.state.editing.senderId === getSignedInUid()
                  ? 'Editing your message'
                  : `Editing ${participantName(
                      this.state.editing.senderId,
                      this.getMembersById(),
                    )}'s message`}{' '}
                &mdash; saving changes it for everyone in the chat.
              </small>
            </div>
            <button
              type="button"
              className="close"
              aria-label="Cancel edit"
              title="Cancel edit"
              onClick={() => this.setState({ editing: null, reply: '' })}
            >
              <span aria-hidden="true">&times;</span>
            </button>
          </div>
        )}
        {this.state.replyingTo &&
          !this.state.editing && (
            <div className="composer-reply">
              <div className="composer-reply__quote">
                {this.renderQuote(
                  replyRefFor(this.state.replyingTo),
                  this.getMembersById(),
                  this.viewerParticipantId(),
                )}
              </div>
              <button
                type="button"
                className="close"
                aria-label="Cancel reply"
                title="Cancel reply"
                onClick={() => this.setState({ replyingTo: null })}
              >
                <span aria-hidden="true">&times;</span>
              </button>
            </div>
          )}
        <textarea
          id="conversation-reply"
          ref={element => (this.replyBox = element)}
          className="form-control"
          rows={this.props.embedded ? 2 : 3}
          value={this.state.reply}
          // Enter is a new line, as in any text box -- only the Send button
          // sends, so a message is never sent half-written by a stray key.
          onChange={e => this.setState({ reply: e.target.value })}
        />
        {this.state.attachment && (
          <div className="composer-attachment">
            <img
              className="composer-attachment__thumb"
              src={this.state.attachment.previewUrl}
              alt="Photo to send"
            />
            <small className="text-muted">
              {this.state.attachment.kind === 'gif' ? 'GIF' : 'Photo'} ready to
              send
            </small>
            <button
              type="button"
              className="close ml-auto"
              aria-label="Remove photo"
              title="Remove photo"
              onClick={this.discardAttachment}
            >
              <span aria-hidden="true">&times;</span>
            </button>
          </div>
        )}
        {this.state.attachmentError && (
          <div className="alert alert-warning mt-2 mb-0">
            {this.state.attachmentError}
          </div>
        )}
        {this.props.sendError && (
          <div className="alert alert-danger mt-2">
            <strong>Message not sent.</strong>
            <div>{this.props.sendError}</div>
          </div>
        )}
        <div className="composer-actions mt-2">
          {/* A real button that opens a hidden file input, so it is
              reachable from the keyboard like the Send beside it. */}
          <input
            ref={element => (this.filePicker = element)}
            type="file"
            accept="image/*"
            className="d-none"
            onChange={this.pickAttachment}
          />
          <button
            type="button"
            className="btn btn-outline-secondary mr-2"
            disabled={this.props.sending || this.state.preparingAttachment}
            onClick={() => this.filePicker && this.filePicker.click()}
          >
            <i className="fa fa-picture-o fa-fw" aria-hidden="true" />{' '}
            {this.state.preparingAttachment
              ? 'Reading photo...'
              : 'Attach photo'}
          </button>
          {this.canPollIn(conversation) &&
            !this.state.editing && (
              <button
                type="button"
                className="btn btn-outline-secondary mr-2"
                disabled={this.props.sending}
                onClick={() =>
                  this.setState({
                    pollDraft: {
                      question: '',
                      options: ['', ''],
                      multiple: false,
                    },
                    replyingTo: null,
                  })
                }
              >
                <i className="fa fa-bar-chart fa-fw" aria-hidden="true" /> Poll
              </button>
            )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSend}
            onClick={this.sendReply}
          >
            {this.state.editing
              ? 'Save edit'
              : this.props.sending
                ? 'Sending...'
                : 'Send'}
          </button>
        </div>
      </div>
    );
  }

  /**
   * What stands in for the reply box on a Tiny Champion's thread: why it is
   * closed and who to contact instead, with a way there. The same wording
   * as the composer's refusal, so the rule reads the same wherever it is
   * met.
   */
  renderTinyChampionNotice(member) {
    const membersById = this.getMembersById();
    const ownerId = billingOwnerIdOf(member);
    const owner = ownerId ? membersById[ownerId] : null;

    return (
      <div className="alert alert-danger mt-3">
        <strong>Tiny Champions cannot be messaged directly.</strong>
        <div>
          {owner ? (
            <React.Fragment>
              Contact {participantName(ownerId, membersById)}, who pays for
              them, instead.{' '}
              <NavLink
                to={`/MemberConversation/${ownerId}`}
                className="alert-link"
              >
                Message {participantName(ownerId, membersById)}
              </NavLink>
            </React.Fragment>
          ) : (
            // Nothing to link to: the profile has no billing parent recorded.
            'Contact the person who pays for them instead. No billing parent is recorded on their profile.'
          )}
        </div>
      </div>
    );
  }

  getMembersById() {
    return indexMembersById(this.props.allMembers);
  }

  selectConversation = (conversation, e) => {
    this.openConversation(conversation.id);
    clearTimeout(this.focusTimer);
    const reduceMotion =
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.state.focused || !e || !e.currentTarget || reduceMotion) {
      this.setState({ focused: true, focusing: false });
      return;
    }
    // Fade the other chats first; componentDidUpdate then slides this one up.
    const item = e.currentTarget;
    this.setState({ focusing: true });
    this.focusTimer = setTimeout(() => {
      this.focusItem = item;
      this.focusFrom = item.getBoundingClientRect().top;
      this.setState({ focused: true, focusing: false });
    }, FOCUS_FADE_MS);
  };

  // The chat panel counts as part of the focused thread, so typing a reply
  // does not end the focus.
  leaveFocusOnOutsideClick = e => {
    if (
      this.state.focused &&
      !(
        e.target.closest &&
        e.target.closest('.conversation-item.active, .conversation-focus-keep')
      )
    ) {
      this.setState({ focused: false });
    }
  };

  /**
   * This staff member's own participant id, for telling their own messages
   * apart from a student's.
   *
   * The uid Firebase signed us in as -- the same value the send path writes
   * as senderId, so the two are comparable by construction. Deriving it from
   * space + username instead only matched staff with no member record of
   * their own; for everyone else nothing was ever recognised as theirs.
   */
  viewerParticipantId() {
    return getSignedInUid();
  }

  renderList(membersById) {
    const { conversations, loading, error } = this.props;

    if (loading) {
      return <ReactSpinner />;
    }

    if (error) {
      return (
        <div className="alert alert-danger">
          <strong>Could not load messages.</strong>
          <div>{error}</div>
        </div>
      );
    }

    if (conversations.size < 1) {
      return <p>No messages yet.</p>;
    }

    const sorted = conversations
      .toArray()
      // Threads this viewer removed stay hidden until something newer
      // arrives, matching how the app treats them.
      .filter(conversation => !isConversationCleared(conversation))
      .filter(conversation =>
        matchesConversationKind(
          conversation,
          this.state.kind,
          getSignedInUid(),
        ),
      )
      .filter(conversation => this.matchesSearch(conversation, membersById))
      .filter(
        conversation =>
          !this.state.focused || conversation.id === this.state.selectedId,
      )
      .filter(
        conversation =>
          !this.state.billingOwnersOnly ||
          involvesBillingOwner(
            conversation,
            billingOwnerIds(this.props.allMembers),
            getSignedInUid(),
          ),
      )
      .sort(
        (a, b) =>
          (b.updatedAt ? b.updatedAt.getTime() : 0) -
          (a.updatedAt ? a.updatedAt.getTime() : 0),
      );

    if (sorted.length < 1) {
      return (
        <React.Fragment>
          {this.renderKindFilter()}
          {this.renderSearch()}
          <p>
            {this.state.search.trim()
              ? `No messages match "${this.state.search.trim()}".`
              : this.state.billingOwnersOnly
                ? 'No messages with billing owners.'
                : 'Nothing matches this filter.'}
          </p>
        </React.Fragment>
      );
    }

    const viewerId = this.viewerParticipantId();

    return (
      <React.Fragment>
        {this.state.focused ? (
          <button
            type="button"
            className="close mb-2"
            aria-label="Show all conversations"
            title="Show all conversations"
            onClick={() => this.setState({ focused: false })}
          >
            <span aria-hidden="true">&times;</span>
          </button>
        ) : (
          <div
            className={
              'conversation-fade' +
              (this.state.focusing ? ' conversation-fade--out' : '')
            }
          >
            {this.renderKindFilter()}
            {this.renderSearch()}
          </div>
        )}
        <ul className="list-group">
          {sorted.map(conversation => {
            // Groups are named after the group, so the sender of the latest
            // message would otherwise be invisible in this list.
            const senderLabel = lastMessageSenderLabel(
              conversation,
              membersById,
              viewerId,
            );

            return (
              <li
                key={conversation.id}
                // Bold is the unread mark, as in a mail list: it lifts once
                // the thread is opened. "Needs reply" stays on until the
                // viewer answers, so the two say different things.
                className={
                  'list-group-item conversation-item conversation-fade' +
                  (conversation.id === this.state.selectedId
                    ? ' active'
                    : this.state.focusing
                      ? ' conversation-fade--out'
                      : '') +
                  (isUnread(conversation) ? ' font-weight-bold' : '')
                }
                role="button"
                tabIndex="0"
                onClick={e => this.selectConversation(conversation, e)}
                onKeyPress={e => this.selectConversation(conversation, e)}
              >
                {this.renderAvatar(conversation, membersById)}
                <div className="conversation-item__body">
                  {/* Read top to bottom: whose thread it is, then who said
                      the last thing in it, then what they said. */}
                  <div className="conversation-item__title">
                    {conversationTitle(conversation, membersById)}
                    {/* A reply is labelled as one rather than as a group:
                        its other members are simply the school's staff. */}
                    {conversation.isAnnouncementReply && (
                      <span className="badge badge-info ml-2">
                        Announcement reply
                      </span>
                    )}
                    {/* Shared with every program manager, so nobody takes
                        it for a private chat. */}
                    {conversation.isSharedOneToOne && (
                      <span className="badge badge-success ml-2">
                        {SHARED_ONE_TO_ONE_LABEL}
                      </span>
                    )}
                    {conversation.isGroup &&
                      !conversation.isAnnouncementReply && (
                        <span className="badge badge-secondary ml-2">
                          Group · {(conversation.participantIds || []).length}
                        </span>
                      )}
                    {conversation.isBroadcast && (
                      <span className="badge badge-warning ml-2">
                        Broadcast
                      </span>
                    )}
                    {conversation.isAnnouncement && (
                      <span className="badge badge-info ml-2">
                        Announcement
                      </span>
                    )}
                  </div>
                  {conversation.lastMessage && (
                    <div>
                      <small>
                        {/* The sender is named in groups, where the title is
                            the group's and says nothing about who spoke. */}
                        {senderLabel && <strong>{senderLabel}: </strong>}
                        {conversation.lastMessage.text}
                      </small>
                      {needsReply(conversation, getSignedInUid()) &&
                        // Viewed since the last message: flag cleared.
                        !isConversationDismissed(conversation) && (
                          <span
                            className="ml-2"
                            title="Needs reply"
                            aria-label="Needs reply"
                          >
                            <Flag className="attention icon icon-svg" />
                          </span>
                        )}
                    </div>
                  )}
                  <small className="text-muted">
                    {when(conversation.updatedAt)}
                  </small>
                </div>
                {/* Last in the row rather than floated, so it keeps its place
                    beside the text however long the text runs. */}
                {isUnread(conversation) && (
                  <span
                    className="badge badge-primary badge-pill conversation-item__unread"
                    title={`${conversation.unreadCount} unread`}
                  >
                    {conversation.unreadCount}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </React.Fragment>
    );
  }

  /**
   * What a message is answering, above what it says.
   *
   * Drawn from the snapshot stored on the reply rather than looked up, so it
   * still reads correctly once the original has been withdrawn. A left rule
   * rather than a filled box, matching the app, so a run of replies does not
   * turn the thread into nested blocks.
   */
  /**
   * A message's attachment, above any caption. Photos and GIFs open full size
   * in a new tab; a voice message plays in place. The portal sends only
   * photos and GIFs, but shows everything the app can send.
   *
   * Sized from the dimensions stored with it where known, so the thread does
   * not jump as each image arrives.
   */
  renderMedia(media) {
    if (!media) {
      return null;
    }

    if (media.kind === 'audio') {
      return (
        <audio
          className="message__audio"
          controls
          preload="metadata"
          src={media.url}
        >
          <a href={media.url} target="_blank" rel="noopener noreferrer">
            Voice message
          </a>
        </audio>
      );
    }

    if (media.kind === 'image' || media.kind === 'gif') {
      return (
        <a
          className="message__media-link"
          href={media.url}
          target="_blank"
          rel="noopener noreferrer"
          title="Open full size"
        >
          <img
            className="message__media"
            src={media.url}
            alt={media.kind === 'gif' ? 'GIF' : 'Photo'}
            width={media.width || undefined}
            height={media.height || undefined}
            loading="lazy"
          />
        </a>
      );
    }

    // A kind this portal does not know yet: still reachable, never silent.
    return (
      <a href={media.url} target="_blank" rel="noopener noreferrer">
        Attachment
      </a>
    );
  }

  renderQuote(replyTo, membersById, viewerId) {
    if (!replyTo) {
      return null;
    }

    const mine = !!viewerId && replyTo.senderId === viewerId;

    return (
      <div className="message__quote">
        <div className="message__quote-author">
          {mine ? 'You' : participantName(replyTo.senderId, membersById)}
        </div>
        {/* An attachment quoted by name: the portal cannot show the photo
            itself, and an empty line would read as a quote of nothing. */}
        <div className="message__quote-text">
          {replyTo.text || quotedMediaLabel(replyTo.mediaKind)}
        </div>
      </div>
    );
  }

  /**
   * The face of a row: a member's photograph, their initials, or an icon for
   * the kinds of thread that are not one person. It is read before the name,
   * so a familiar thread can be found by its shape rather than by reading
   * every line.
   *
   * Decorative throughout -- whatever it stands for is written beside it, so
   * a screen reader is better off skipping it.
   */
  renderAvatar(conversation, membersById) {
    // The three kinds that are not a person get an icon and the colour their
    // badge already uses, so the row and its label agree.
    if (conversation.isAnnouncement) {
      return (
        <span
          className="conversation-avatar conversation-avatar--announcement"
          aria-hidden="true"
        >
          <i className="fa fa-bullhorn" />
        </span>
      );
    }

    if (conversation.isBroadcast) {
      return (
        <span
          className="conversation-avatar conversation-avatar--broadcast"
          aria-hidden="true"
        >
          <i className="fa fa-bullhorn" />
        </span>
      );
    }

    if (conversation.isGroup && !conversation.isAnnouncementReply) {
      return (
        <span
          className="conversation-avatar conversation-avatar--group"
          aria-hidden="true"
        >
          <i className="fa fa-users" />
        </span>
      );
    }

    // A reply to an announcement shows the member who replied, the same person
    // it is named after -- not whichever participant happens to be first.
    const otherId =
      conversation.isAnnouncementReply && conversation.announcementMember
        ? conversation.announcementMember
        : conversation.otherParticipantId;
    const photo = participantPhoto(otherId, membersById);
    // A photo that will not load -- a moved file, an expired link, a value
    // that is not a URL at all -- falls back to initials rather than leaving
    // the browser's broken-image icon in the list.
    if (photo && !this.state.brokenPhotos[photo]) {
      return (
        <img
          className="conversation-avatar conversation-avatar--photo"
          src={photo}
          alt=""
          aria-hidden="true"
          onError={() =>
            this.setState(state => ({
              brokenPhotos: { ...state.brokenPhotos, [photo]: true },
            }))
          }
        />
      );
    }

    return (
      <span
        className={`conversation-avatar conversation-avatar--tone${toneOf(
          otherId,
        )}`}
        aria-hidden="true"
      >
        {participantInitials(otherId, membersById)}
      </span>
    );
  }

  /**
   * Whether a thread matches the search box.
   *
   * Matches the name the row actually shows, so what you type lines up with
   * what you can see. For a group it also matches any participant, since a
   * group is titled by its own name -- searching a student should still find
   * the group they are in rather than appearing to lose them.
   */
  matchesSearch(conversation, membersById) {
    const query = this.state.search.trim().toLowerCase();
    if (!query) {
      return true;
    }

    if (
      conversationTitle(conversation, membersById)
        .toLowerCase()
        .includes(query)
    ) {
      return true;
    }

    return (conversation.participantIds || []).some(participantId =>
      participantName(participantId, membersById)
        .toLowerCase()
        .includes(query),
    );
  }

  renderSearch() {
    return (
      <div className="form-group">
        <label className="sr-only" htmlFor="conversation-search">
          Search messages by name
        </label>
        <input
          id="conversation-search"
          type="search"
          className="form-control"
          placeholder="Search by name"
          value={this.state.search}
          onChange={e => this.setState({ search: e.target.value })}
        />
        <div className="form-check mt-2">
          <input
            id="conversation-billing-owners"
            type="checkbox"
            className="form-check-input"
            checked={this.state.billingOwnersOnly}
            onChange={e =>
              this.setState({ billingOwnersOnly: e.target.checked })
            }
          />
          <label
            className="form-check-label"
            htmlFor="conversation-billing-owners"
          >
            Billing owners only
          </label>
        </div>
      </div>
    );
  }

  renderKindFilter() {
    return (
      <ul className="nav mb-2 conversation-filter" role="tablist">
        {Object.keys(CONVERSATION_KIND_LABELS).map(kind => (
          <li className="nav-item" key={kind}>
            <button
              type="button"
              role="tab"
              aria-selected={this.state.kind === kind}
              // The same grey buttons as Send; the selected one is darker.
              className={
                'nav-link btn btn-primary' +
                (this.state.kind === kind ? ' active' : '')
              }
              onClick={() => this.setState({ kind })}
            >
              {CONVERSATION_KIND_LABELS[kind]}
            </button>
          </li>
        ))}
      </ul>
    );
  }

  /**
   * A group's name and its participants, above the messages, so it is clear
   * who can see the thread. Nothing for a 1:1 -- the list already names the
   * one other person.
   */
  hasGroupHeader(conversation) {
    return (
      !!conversation &&
      !!(
        conversation.isGroup ||
        conversation.isAnnouncementReply ||
        conversation.isSharedOneToOne
      )
    );
  }

  renderGroupHeader(membersById) {
    const conversation = this.getSelectedConversation();
    if (!this.hasGroupHeader(conversation)) {
      return null;
    }

    // In the pop-up the thread's buttons share a line with what says why the
    // thread exists, or with its title where nothing does.
    const actions = this.props.embedded ? this.renderThreadActions() : null;
    const beside = line => (
      <div className="d-flex flex-wrap align-items-center justify-content-between">
        {line}
        {actions}
      </div>
    );
    const title = (
      <h5 className="mb-1">{conversationTitle(conversation, membersById)}</h5>
    );

    const participantIds = conversation.participantIds || [];
    const showNames = this.state.participantsShownFor === conversation.id;

    return (
      <div className="mb-3">
        {conversation.isSharedOneToOne || conversation.isAnnouncementReply
          ? title
          : beside(title)}
        {/* Says why the thread exists: without it, a member's name above a
            row of staff reads like an ordinary group. */}
        {conversation.isAnnouncementReply &&
          beside(
            <div className="mb-1">
              <span className="badge badge-info">Announcement reply</span>{' '}
              <small className="text-muted">
                Replied to an announcement. Everyone below can see and answer.
              </small>
            </div>,
          )}
        {conversation.isSharedOneToOne &&
          beside(
            <div className="mb-1">
              <span className="badge badge-success">
                {SHARED_ONE_TO_ONE_LABEL}
              </span>{' '}
              <small className="text-muted">
                Every program manager is in it. Everyone below can see and
                answer.
              </small>
            </div>,
          )}
        <div className="mb-1">
          <small className="text-muted">
            {participantCountLabel(participantIds.length)}
          </small>
          {/* A big group is summed up as a number; the names are a click
              away for when it matters who is in it. */}
          {participantIds.length > MAX_LISTED_PARTICIPANTS && (
            <button
              type="button"
              className="btn btn-link btn-sm p-0 ml-2"
              aria-expanded={showNames}
              onClick={() =>
                this.setState({
                  participantsShownFor: showNames ? null : conversation.id,
                })
              }
            >
              <small>{showNames ? 'Hide names' : 'Show names'}</small>
            </button>
          )}
        </div>
        {(participantIds.length <= MAX_LISTED_PARTICIPANTS || showNames) && (
          <ul className="list-inline mb-0">
            {participantIds.map(participantId => (
              <li key={participantId} className="list-inline-item">
                <span className="badge badge-light">
                  {participantName(participantId, membersById)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <hr />
      </div>
    );
  }

  /**
   * Withdrawing applies to announcements and broadcasts only: those are
   * published outward, and a mistake in one is worth taking back. An ordinary
   * chat message is half of a two-way conversation the student has already
   * read and may have answered -- removing it would leave a gap in something
   * they can still see.
   */
  canRemove(conversation, message) {
    if (!conversation || !message || message.deleted) {
      return false;
    }
    // Not in a private one-to-one chat: there it reads as taking back what
    // was said to one person mid-conversation, and the thread's own
    // "Delete for everyone" above still clears the whole chat. Kept where
    // withdrawing a single post is the point -- groups, broadcasts and
    // announcements.
    if (
      !conversation.isGroup &&
      !conversation.isBroadcast &&
      !conversation.isAnnouncement
    ) {
      return false;
    }
    // Your own messages -- and, in a chat shared with every program manager,
    // any message the team sent, so a colleague who is away is not the only
    // one who can take it back. The rules decide this too, but offering a
    // control that always fails is worse than not offering it.
    return (
      message.senderId === getSignedInUid() ||
      this.sentByTheTeam(conversation, message) ||
      // Any announcement, whoever on the team posted it -- only program
      // managers see Messages here, and the rules let staff withdraw one.
      conversation.isAnnouncementThread
    );
  }

  /**
   * A program manager's message in a chat shared with every program manager
   * (a one-to-one with one, or a group or broadcast with one in it). Only program managers
   * see Messages here, so the viewer is always one.
   */
  sentByTheTeam(conversation, message) {
    return (
      !!conversation &&
      !!message &&
      conversation.pmShared &&
      this.state.programManagerIds.has(message.senderId)
    );
  }

  /**
   * Whether this message's words can be changed: your own; the team's in a
   * chat shared with every program manager; or an announcement, which any
   * staff member may correct. Never a tombstone, and never a delivered copy
   * of an announcement -- that follows the announcement when it is edited.
   */
  canEdit(conversation, message) {
    // A poll's question lives in the poll; editing its preview text would
    // not change it.
    if (
      !conversation ||
      !message ||
      message.deleted ||
      message.broadcast ||
      message.poll
    ) {
      return false;
    }
    return (
      message.senderId === getSignedInUid() ||
      this.sentByTheTeam(conversation, message) ||
      conversation.isAnnouncementThread
    );
  }

  startEdit(message) {
    this.setState({
      editing: message,
      reply: message.text || '',
      replyingTo: null,
    });
    if (this.replyBox) {
      this.replyBox.focus();
    }
  }

  /**
   * Sits above the thread rather than in the group header, which only renders
   * for groups -- a 1:1 chat needs removing just as much.
   */
  renderThreadActions() {
    // A draft is not on anyone's list yet, so there is nothing to remove.
    const conversation = this.getSelectedConversation();
    if (!conversation) {
      return null;
    }
    const busy = this.props.deletingId === conversation.id;
    const size = this.props.embedded ? ' btn-sm' : '';
    return (
      // The same buttons as Send; deleting for everyone in red.
      <div className="text-right mb-2 conversation-actions">
        {/* Not in the profile's pop-up: that is how a removed thread is
            still reached. */}
        {!this.props.embedded && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={this.removeConversation}
          >
            Remove from my list
          </button>
        )}
        {/*
          The school's announcement thread is managed from the Announcements
          page, where withdrawing a post also cleans up its deliveries.
        */}
        {!conversation.isAnnouncementThread && (
          <button
            type="button"
            className={`btn btn-primary conversation-delete${size}`}
            disabled={busy}
            onClick={this.deleteConversationForEveryone}
          >
            {busy ? 'Deleting...' : 'Delete for everyone'}
          </button>
        )}
      </div>
    );
  }

  /**
   * Clean-up: the whole thread, messages and all, gone from every
   * participant's list in both GB Members and the BJJ Members app. Unlike
   * deleting a message this leaves no tombstone -- it is for removing
   * threads that should not exist, not for editing history.
   */
  deleteConversationForEveryone = async () => {
    const conversation = this.getSelectedConversation();
    if (!conversation) {
      return;
    }

    const confirmed = await confirm(
      <span>
        <span>
          This deletes the <strong>entire message thread</strong> and every
          message in it, for everyone in it &mdash; in GB Members and in the BJJ
          Members app. It cannot be undone. A copy is kept for security review
          only.
        </span>
      </span>,
      'Delete for everyone',
      'Cancel',
    );
    if (!confirmed) {
      return;
    }

    this.props.deleteConversation({ conversationId: conversation.id });

    // On a member's profile thread, fall back to the empty draft so a new
    // conversation can be started; on the full page, just deselect.
    const memberId = routeMemberId(this.props);
    this.setState({
      selectedId: memberId ? conversation.id : null,
      draftMemberId: memberId ? memberId : null,
      reply: '',
      failed: [],
      replyingTo: null,
    });
  };

  removeConversation = async () => {
    const conversation = this.getSelectedConversation();
    const viewerId = getSignedInUid();
    if (!conversation || !viewerId) {
      return;
    }

    const confirmed = await confirm(
      <span>
        <span>
          This removes the thread from <strong>your</strong> list only &mdash;
          the other person keeps it and sees no change. It comes back if they
          send something new.
        </span>
      </span>,
      'Remove from my list',
      'Cancel',
    );
    if (!confirmed) {
      return;
    }

    this.props.clearConversation({
      conversationId: conversation.id,
      viewerId,
    });
    this.setState({
      selectedId: null,
      reply: '',
      failed: [],
      replyingTo: null,
    });
  };

  removeMessage = async message => {
    const conversation = this.getSelectedConversation();
    // Only the school's OWN thread may be hard-deleted -- that is what
    // triggers the fan-out cleanup. A delivered copy is not
    // `announcement: true`, so the same delete is refused; it gets a
    // tombstone like any other message.
    const announcement = !!(conversation && conversation.isAnnouncementThread);

    const confirmed = await confirm(
      <span>
        <span>
          {announcement
            ? 'This announcement will be withdrawn from everyone who received it.'
            : `This replaces it with “${DELETED_MESSAGE_TEXT}” for everyone in the chat. If they have already read it, or seen the notification, you cannot undo that.`}
        </span>
      </span>,
      announcement ? 'Withdraw announcement' : 'Delete for everyone',
      'Cancel',
    );
    if (!confirmed) {
      return;
    }

    this.props.deleteMessage({
      conversationId: this.state.selectedId,
      messageId: message.id,
      // Announcements are deleted outright so the fan-out copies go too;
      // everything else leaves a tombstone.
      announcement,
    });
  };

  /**
   * The empty thread for a member who has not been messaged yet. Nothing is
   * in Firestore to listen to, so this stands in until the first send.
   */
  renderDraftThread(membersById) {
    return (
      <React.Fragment>
        {/* The pop-up is opened from their own profile, so goes unnamed. */}
        {!this.props.embedded && (
          <h5 className="mb-3">
            {participantName(this.state.draftMemberId, membersById)}
          </h5>
        )}
        <p className="text-muted">
          No messages yet.
          {/* Not promised when the box below is closed to them. */}
          {!this.blockedTinyChampion() &&
            ' Anything you send here starts a private message thread with them.'}
        </p>
        <ul className="list-unstyled conversation-thread">
          {this.renderLocalSends(null)}
        </ul>
      </React.Fragment>
    );
  }

  /**
   * The part of the thread that is not in Firestore: what failed, and what
   * is on its way. Both are the viewer's own and both belong at the end, so
   * they share the day separator rather than each deciding on one.
   */
  renderLocalSends(lastDeliveredDay) {
    const pending = this.state.pending;
    if (this.state.failed.length < 1 && !pending) {
      return null;
    }
    // These are always from now, so they sit under Today. The separator is
    // only needed when the last delivered message was on an earlier day.
    const today = dayKey(new Date());
    const needsSeparator =
      lastDeliveredDay !== undefined && lastDeliveredDay !== today;

    // A failed or pending send is always the viewer's own, so it belongs on
    // their side of the thread -- rendered on the left it would read as a
    // message from the other person.
    return [
      needsSeparator && (
        <li key="failed-day" className="message-day" aria-hidden="true">
          <span>{dayLabel(new Date())}</span>
        </li>
      ),
      ...this.state.failed.map(failure => (
        <li key={failure.id} className="message message--mine">
          <div className="message__sender">
            <small>
              <strong>You</strong>
            </small>
          </div>
          <div className="message__bubble text-muted">
            {this.renderQuote(
              failure.replyTo,
              this.getMembersById(),
              this.viewerParticipantId(),
            )}
            {failure.previewUrl && (
              <img
                className="message__media"
                src={failure.previewUrl}
                alt="Photo not sent"
              />
            )}
            {failure.text}
          </div>
          <div className="message__meta">
            <small>
              <span className="text-muted">{timeOf(failure.createdAt)}</span>
            </small>
            <div>
              <small className="text-danger">Message failed to send</small>
            </div>
          </div>
        </li>
      )),
      pending && (
        <li key={pending.id} className="message message--mine message--pending">
          <div className="message__sender">
            <small>
              <strong>You</strong>
            </small>
          </div>
          <div className="message__bubble">
            {this.renderQuote(
              pending.replyTo,
              this.getMembersById(),
              this.viewerParticipantId(),
            )}
            {pending.previewUrl && (
              <img
                className="message__media"
                src={pending.previewUrl}
                alt="Photo being sent"
              />
            )}
            {pending.text}
          </div>
          <div className="message__meta">
            <small className="text-muted">
              <i className="fa fa-clock-o fa-fw" aria-hidden="true" />{' '}
              Sending...
            </small>
          </div>
        </li>
      ),
    ];
  }

  renderThread(membersById) {
    const { messages, messagesLoading, messagesError } = this.props;

    if (!this.state.selectedId) {
      return <p>Select a message thread to read it.</p>;
    }

    // Still a draft while the first send is in flight (see componentDidUpdate).
    if (this.state.draftMemberId) {
      return this.renderDraftThread(membersById);
    }

    if (messagesLoading) {
      return <ReactSpinner />;
    }

    if (messagesError) {
      return (
        <div className="alert alert-danger">
          <strong>Could not load messages.</strong>
          <div>{messagesError}</div>
        </div>
      );
    }

    if (messages.size < 1 && this.state.failed.length < 1) {
      return (
        <React.Fragment>
          {this.renderGroupHeader(membersById)}
          <p>No messages in this thread.</p>
        </React.Fragment>
      );
    }

    const selectedConversation = this.getSelectedConversation();
    const viewerId = this.viewerParticipantId();
    // The most recent day with a separator above it, threaded through the map.
    let lastDay = '';
    // Who sent the previous message, so a run from one person is named once.
    let lastSender = null;

    return (
      <React.Fragment>
        {this.renderGroupHeader(membersById)}
        {this.props.deleteError && (
          <div className="alert alert-danger">
            <strong>Could not remove that.</strong>
            <div>{this.props.deleteError}</div>
          </div>
        )}
        <ul className="list-unstyled conversation-thread">
          {messages.toArray().map(message => {
            // Whose message this is. Everything below keys off it: which side
            // the bubble sits on, its colour, and whether the name is worth
            // showing at all.
            const mine = !!viewerId && message.senderId === viewerId;

            // A separator wherever the calendar day changes, so the date is
            // read once per day rather than on every message. Compared with
            // the last DATED message, not simply the previous one: a message
            // just sent has no timestamp until the server stamps it, and
            // treating that gap as a day change put a second "Today" under
            // every fresh send.
            const day = dayKey(message.createdAt);
            const newDay = !!day && day !== lastDay;
            if (day) {
              lastDay = day;
            }

            // Several messages in a row from the same person read as one
            // turn: the name goes on the first and the rest tuck up under it.
            // A new day always restarts the run, since the separator between
            // them has already broken the visual link.
            const continued = !newDay && message.senderId === lastSender;
            lastSender = message.senderId;

            return (
              <React.Fragment key={message.id}>
                {newDay &&
                  message.createdAt && (
                    <li className="message-day" aria-hidden="true">
                      <span>{dayLabel(message.createdAt)}</span>
                    </li>
                  )}
                <li
                  className={`message ${
                    mine ? 'message--mine' : 'message--theirs'
                  }${continued ? ' message--continued' : ''}`}
                >
                  {/* Who is speaking, read before what they said. Once per
                      run: the messages beneath are the same person's. */}
                  {!continued && (
                    <div className="message__sender">
                      <small>
                        <strong>
                          {mine
                            ? 'You'
                            : participantName(message.senderId, membersById)}
                        </strong>
                      </small>
                    </div>
                  )}
                  <div className="message__bubble">
                    {/* Withdrawn messages show nothing but their tombstone --
                        the quote is part of what was taken back. */}
                    {!message.deleted &&
                      this.renderQuote(message.replyTo, membersById, viewerId)}
                    {!message.deleted && this.renderMedia(message.media)}
                    {message.deleted ? (
                      <em className="text-muted">
                        {message.announcementRemoved
                          ? ANNOUNCEMENT_REMOVED_TEXT
                          : DELETED_MESSAGE_TEXT}
                      </em>
                    ) : message.poll ? (
                      this.renderPoll(
                        selectedConversation,
                        message,
                        membersById,
                      )
                    ) : (
                      message.text
                    )}
                  </div>
                  <div className="message__meta">
                    <small>
                      <span className="text-muted">
                        {timeOf(message.createdAt)}
                        {!message.deleted && message.editedAt && ' · edited'}
                      </span>
                    </small>
                    {this.canEdit(selectedConversation, message) && (
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 ml-2"
                        onClick={() => this.startEdit(message)}
                      >
                        <small>Edit</small>
                      </button>
                    )}
                    {/* Only where an answer could be sent, and never on a
                        tombstone -- there is nothing left to quote. The same
                        rule the app's message menu applies. */}
                    {!message.deleted &&
                      this.canComposeIn(selectedConversation) && (
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 ml-2"
                          onClick={() => this.startReply(message)}
                        >
                          <small>Reply</small>
                        </button>
                      )}
                    {this.canRemove(selectedConversation, message) && (
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 ml-2"
                        disabled={this.props.deletingId === message.id}
                        onClick={() => this.removeMessage(message)}
                      >
                        <small>
                          {this.props.deletingId === message.id
                            ? 'Deleting...'
                            : 'Delete for everyone'}
                        </small>
                      </button>
                    )}
                  </div>
                </li>
              </React.Fragment>
            );
          })}

          {this.renderLocalSends(
            messages.size > 0 ? dayKey(messages.last().createdAt) : null,
          )}
          <li ref={element => (this.threadEnd = element)} aria-hidden="true" />
        </ul>
      </React.Fragment>
    );
  }

  renderNoAccess() {
    return (
      <div className="container-fluid leads">
        <div className="leadContents">
          <div className="options">
            <h4 className="title">Messages</h4>
            <p>{noConversationsAccessMessage(this.props.space)}</p>
          </div>
        </div>
      </div>
    );
  }

  render() {
    // Routes are reachable by URL, so the page guards itself rather than
    // relying on the Send tab having hidden the link.
    if (!canUseConversations(this.props.profile, this.props.space)) {
      return this.renderNoAccess();
    }

    const membersById = this.getMembersById();

    // Inside the profile's pop-up: the pop-up supplies the title and the way
    // out, so only the thread itself is drawn.
    if (this.props.embedded) {
      return (
        // Inside the pop-up's dark name tab (MemberMessageModal): the same
        // grey band and white Chat section as the Messages page.
        <div className="conversation-embedded conversationsBody">
          <div className="conversationsSection">
            {this.renderMemberThreadBody(membersById)}
          </div>
        </div>
      );
    }

    if (routeMemberId(this.props)) {
      return this.renderMemberThread(membersById);
    }

    // Laid out like a member's profile: the title in a dark tab, on a grey
    // band, with each part in a white section of its own.
    return (
      <div className="container-fluid leads conversationsPage">
        <StatusMessagesContainer />
        <div className="leadContents">
          <div className="options">
            <div className="conversationsHeader">
              <h4 className="title">Messages</h4>
            </div>
            <div className="row conversationsBody conversationsSplit">
              <div className="col-md-4">
                <div className="conversationsSection">
                  <h4 className="d-flex align-items-center justify-content-between">
                    Conversations
                    <NavLink
                      to="/NewConversation?from=Conversations"
                      className="btn btn-primary btn-sm"
                    >
                      New Message
                    </NavLink>
                  </h4>
                  {this.renderList(membersById)}
                </div>
              </div>
              <div className="col-md-8 conversation-focus-keep">
                <div className="conversationsSection">
                  <h4>Chat</h4>
                  {this.state.selectedId && this.renderThreadActions()}
                  {this.renderThread(membersById)}
                  {this.state.selectedId && this.renderComposer()}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /**
   * The page as reached from a member's profile: just the thread with that
   * one person, without the list of everyone else. The list normally shows
   * load errors and the spinner, so those are rendered here instead.
   */
  renderMemberThread(membersById) {
    const memberId = routeMemberId(this.props);

    const conversation = this.getSelectedConversation();
    const withId =
      this.state.draftMemberId ||
      (conversation && conversation.otherParticipantId) ||
      null;

    return (
      <div className="container-fluid leads conversationsPage">
        <StatusMessagesContainer />
        <div className="leadContents">
          <div className="options">
            <div className="conversationsHeader">
              <h4 className="title">
                {withId ? participantName(withId, membersById) : 'Messages'}
              </h4>
              <span className="conversationsLinks">
                <NavLink to={`/Member/${memberId}`} className="btn btn-link">
                  Back to profile
                </NavLink>
                <NavLink to="/Conversations" className="btn btn-link">
                  All messages
                </NavLink>
              </span>
            </div>
            <div className="conversationsBody">
              <div className="conversationsSection">
                <h4>Chat</h4>
                {this.renderMemberThreadBody(membersById)}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /**
   * The thread with one member and the box to answer in, without the page
   * around it -- shared by the full page and the profile's Message pop-up,
   * so both behave identically.
   */
  renderMemberThreadBody(membersById) {
    const { loading, error, messagesLoading, messagesError } = this.props;
    // The group header draws the pop-up's buttons itself, when it is shown.
    const inHeader =
      this.props.embedded &&
      !this.state.draftMemberId &&
      !messagesLoading &&
      !messagesError &&
      this.hasGroupHeader(this.getSelectedConversation());

    return (
      <React.Fragment>
        {error && (
          <div className="alert alert-danger">
            <strong>Could not load messages.</strong>
            <div>{error}</div>
          </div>
        )}
        {this.props.conversationId &&
          !this.state.selectedId && (
            <p className="text-muted">This thread has been removed.</p>
          )}
        {loading && !error ? (
          <ReactSpinner />
        ) : (
          this.state.selectedId && (
            <React.Fragment>
              {!inHeader && this.renderThreadActions()}
              {this.renderThread(membersById)}
              {this.renderComposer()}
            </React.Fragment>
          )
        )}
      </React.Fragment>
    );
  }
}

export const ConversationsContainer = compose(
  connect(
    mapStateToProps,
    mapDispatchToProps,
  ),
  lifecycle({
    componentDidMount() {
      if (this.props.allMembers.length === 0 && !this.props.membersLoading) {
        this.props.fetchMembers({ memberInitialLoadComplete: false });
      }

      // The page draws its no-access message instead; don't start listening
      // to Firestore for a school or person without messages.
      if (!canUseConversations(this.props.profile, this.props.space)) {
        return;
      }

      // Every path out of here has to settle `loading`, which starts true:
      // returning quietly leaves the list spinning forever with nothing on
      // screen to say why.
      const app = initialiseFirebase(this.props.space);
      if (!app) {
        this.props.setConversationsError(
          'Firebase is not configured for this space.',
        );
        return;
      }

      const username = this.props.profile && this.props.profile.username;
      if (!username || !this.props.spaceSlug) {
        this.props.setConversationsError(
          'Could not determine the signed-in user or space.',
        );
        return;
      }

      // Firestore gates every read on request.auth, so the listener can only
      // attach once the Firebase sign-in started at login has completed.
      // Subscribing before that just earns a permission-denied, which reads
      // as an empty inbox rather than as the auth problem it is.
      ensureFirebaseSignIn(app, identityKey(this.props.spaceSlug, username))
        .then(uid => {
          if (!uid) {
            this.props.setConversationsError(
              'Not signed in to Firebase — sign out and sign in again to load messages.',
            );
            return;
          }

          if (this.unmounted) {
            // Signing in is asynchronous: by the time it finishes the page
            // may already be gone, and a listener started now would have
            // nobody to stop it.
            return;
          }

          // Query on the uid Firebase actually signed us in as, NOT a
          // derived staff_{space}_{user} string. mintFirebaseToken keys staff
          // WITH a member record to their member GUID, and only staff without
          // one to the staff_ composite -- so deriving it is wrong for anyone
          // who has a member record. The rules compare against
          // request.auth.uid, so filtering on anything else returns documents
          // the rule then refuses, surfacing as permission-denied.
          // spaceSlug and domain let the saga also follow the school's
          // announcement thread, which no participant query can return.
          this.props.subscribeConversations({
            participantId: uid,
            spaceSlug: this.props.spaceSlug,
            domain: FRANCHISE_DOMAIN,
          });
        })
        .catch(e => {
          this.props.setConversationsError(
            `Firebase sign-in failed: ${e && e.message ? e.message : e}`,
          );
        });
    },

    // Leaving the page stops the thread listener. The conversation listener
    // stays on for the whole session -- AppContainer owns it, so the header
    // inbox hears new messages on any page.
    //
    // Inside the profile's pop-up nothing stops: closing it must not freeze
    // the profile's conversation panel behind it.
    componentWillUnmount() {
      this.unmounted = true;
      if (this.props.embedded) {
        return;
      }
      this.props.unsubscribeMessages();
    },
  }),
)(Conversations);
