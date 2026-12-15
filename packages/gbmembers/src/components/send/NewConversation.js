import React, { Component } from 'react';
import { connect } from 'react-redux';
import { compose, lifecycle } from 'recompose';
import { KappNavLink as NavLink } from 'common';
import Select from 'react-select';
import ReactSpinner from 'react16-spinjs';
import { StatusMessagesContainer } from '../StatusMessages';
import { confirm } from '../helpers/Confirmation';
import { prepareChatMedia } from '../../lib/chatMedia';
import { actions as memberActions } from '../../redux/modules/members';
import { actions as conversationActions } from '../../redux/modules/conversations';
import {
  ensureFirebaseSignIn,
  getSignedInUid,
  identityKey,
  FRANCHISE_DOMAIN,
} from '../../lib/firebaseAuth';
import {
  SEND_KINDS,
  isTinyChampion,
  billingOwnerIdOf,
  billingOwnerIds,
  indexMembersById,
} from '../../lib/conversationSchema';
import { matchesMemberFilter } from '../../utils/utils';
import {
  canUseConversations,
  noConversationsAccessMessage,
} from '../../lib/conversationAccess';
import { initialiseFirebase, getFirebaseConfig } from '../../lib/firebase';

const ACTIVE_MEMBERS = '__active_members__';
const INACTIVE_MEMBERS = '__inactive_members__';
const BILLING_OWNERS = '__billing_owners__';

const mapStateToProps = state => ({
  allMembers: state.member.members.allMembers,
  membersLoading: state.member.members.membersLoading,
  memberLists: state.member.app.memberLists,
  space: state.member.app.space,
  spaceSlug: state.member.app.spaceSlug,
  profile: state.member.app.profile,
  sending: state.member.conversations.sending,
  sendError: state.member.conversations.sendError,
  lastSentAt: state.member.conversations.lastSentAt,
});

const mapDispatchToProps = {
  fetchMembers: memberActions.fetchMembers,
  sendMessage: conversationActions.sendMessage,
};

const memberName = member => {
  const name = (
    (member.values['Last Name'] || '') +
    ' ' +
    (member.values['First Name'] || '')
  ).trim();

  // Some member records carry no name fields. Falling back keeps them
  // findable rather than rendering a blank, unsearchable option.
  return name || member.values['Email'] || `Member ${member.id}`;
};

// Status is shown alongside the name so it is obvious when a conversation
// is being started with someone who is not currently active.
const memberLabel = member => {
  const status = member.values['Status'];
  const name = memberName(member);
  const parts = [];
  if (status && status !== 'Active') {
    parts.push(status);
  }
  // Shown so a coach can see who they are about to contact before sending,
  // rather than the safeguarding rule living only in a rules file.
  if (isTinyChampion(member)) {
    parts.push('Tiny Champion');
  }
  return parts.length ? `${name} (${parts.join(', ')})` : name;
};

// One implicit list per membership status, offered in the list filter beside
// the saved lists. Note the existing "Active Members" entry means anyone NOT
// inactive (it predates this and the campaign pages share it), so the strict
// per-status entries are labelled "Status: ..." to keep the two apart.
const STATUS_LISTS = [
  'Active',
  'Pending Freeze',
  'Pending Cancellation',
  'Frozen',
  'Inactive',
];

// How long a send confirmation stays on screen.
const TOAST_MILLIS = 6000;

const KIND_LABELS = {
  [SEND_KINDS.CONVERSATION]: 'Message',
  [SEND_KINDS.GROUP]: 'Group',
  [SEND_KINDS.BROADCAST]: 'Broadcast',
  [SEND_KINDS.ANNOUNCEMENT]: 'Announcement',
};

/**
 * Recipients in words. Named individually up to a point, because "sent to 14
 * members" leaves someone wondering whether the right 14 -- but a long run of
 * names is unreadable in a toast, so the tail is counted instead.
 */
const listNames = names => {
  if (names.length < 1) {
    return 'nobody';
  }
  if (names.length <= 3) {
    return names.join(', ');
  }
  const rest = names.length - 3;
  return `${names.slice(0, 3).join(', ')} and ${rest} ${
    rest === 1 ? 'other' : 'others'
  }`;
};

const byName = (a, b) => {
  const aName = memberName(a).toLowerCase();
  const bName = memberName(b).toLowerCase();
  if (aName < bName) return -1;
  if (aName > bName) return 1;
  return 0;
};

export class NewConversation extends Component {
  constructor(props) {
    super(props);
    this.state = {
      listOption: null,
      memberOptions: [],
      kind: SEND_KINDS.CONVERSATION,
      groupName: '',
      message: '',
      // A photo or GIF to go with the message, ready to upload; what went
      // wrong picking one; and whether one is still being read.
      attachment: null,
      attachmentError: null,
      preparingAttachment: false,
      // What the last send was -- the feature used and who received it --
      // shown as a confirmation without navigating away. Cleared when the next
      // message is typed.
      sent: null,
      // The class the students were filled in from, when the page was opened
      // from Attendance; shown so it's clear where the selection came from.
      prefilledFrom: null,
    };
  }

  /**
   * The saved member lists from the profile, plus the two implicit lists the
   * campaign pages also offer. Each option carries the ids it resolves to,
   * so selecting one narrows the student picker below.
   */
  getListOptions() {
    const { allMembers, memberLists, space } = this.props;

    // Rebuilt only when its inputs actually change. This runs a filter pass
    // per saved list over every member, and render() is re-entered on each
    // keystroke in the message box and both pickers -- recomputing it there
    // stalls typing on a large roster.
    const cached = this.listOptionsCache;
    if (
      cached &&
      cached.allMembers === allMembers &&
      cached.memberLists === memberLists &&
      cached.space === space
    ) {
      return cached.value;
    }

    const options = [
      {
        value: ACTIVE_MEMBERS,
        label: 'Active Members',
        ids: allMembers
          .filter(member => member.values['Status'] !== 'Inactive')
          .map(member => member.id),
      },
      {
        value: INACTIVE_MEMBERS,
        label: 'Inactive Members',
        ids: allMembers
          .filter(member => member.values['Status'] === 'Inactive')
          .map(member => member.id),
      },
      {
        value: BILLING_OWNERS,
        label: 'Billing Owners',
        // Everyone who pays -- for themselves, and possibly for others. The
        // right audience for anything about money, and the way to reach a
        // family through the person who holds the account.
        ids: Array.from(billingOwnerIds(allMembers)),
      },
      ...STATUS_LISTS.map(status => ({
        value: `__status_${status}__`,
        label: `Status: ${status}`,
        ids: allMembers
          .filter(member => member.values['Status'] === status)
          .map(member => member.id),
      })),
    ];

    if (memberLists) {
      memberLists.forEach(list => {
        // The campaign pages also drop anyone marked Opt-Out here, via
        // removeExcludedMembers. That flag is a marketing opt-out -- bulk
        // email and SMS -- and a conversation is not marketing, so it is not
        // applied: a member who meets the list's filters belongs in the list.
        // Members the list explicitly excludes are still left out.
        const excluded = list.excluded !== undefined ? list.excluded : [];
        const matched = matchesMemberFilter(
          space,
          allMembers,
          list.filters,
        ).filter(member => !excluded.includes(member.id));
        options.push({
          value: list.name,
          label: list.name,
          ids: matched.map(member => member.id),
        });
      });
    }

    const value = options.filter(option => option.ids.length > 0);
    this.listOptionsCache = { allMembers, memberLists, space, value };
    return value;
  }

  /**
   * Students available to message, narrowed by the selected list. With no
   * list chosen every member is offered -- unlike a bulk campaign, a one to
   * one conversation with a frozen or inactive member is legitimate.
   */
  getStudentOptions() {
    const { allMembers } = this.props;
    const { listOption } = this.state;

    // Same reasoning as getListOptions: this sorts the whole roster, and a
    // fresh array identity here also makes react-select rebuild its menu on
    // every keystroke.
    const cached = this.studentOptionsCache;
    if (
      cached &&
      cached.allMembers === allMembers &&
      cached.listOption === listOption
    ) {
      return cached.value;
    }

    const pool = listOption
      ? allMembers.filter(member => listOption.ids.includes(member.id))
      : allMembers;

    // The label only marks a Tiny Champion; it does not say who to contact
    // instead, because for a group, broadcast or announcement they are a
    // normal recipient. The 1:1 case, where they are refused, names the
    // billing owner in its own alert below the picker.
    const value = pool
      .slice()
      .sort(byName)
      .map(member => ({
        value: member.id,
        label: memberLabel(member),
        isTiny: isTinyChampion(member),
      }));
    this.studentOptionsCache = { allMembers, listOption, value };
    return value;
  }

  handleListChange = listOption => {
    // Drop any selected student who falls outside the new list, rather than
    // leaving a selection on screen that contradicts the filter.
    this.setState(state => ({
      listOption,
      memberOptions: listOption
        ? state.memberOptions.filter(option =>
            listOption.ids.includes(option.value),
          )
        : state.memberOptions,
    }));
  };

  /**
   * This portal's own participant id, matching what the mobile app expects
   * for staff. Null until the member app has loaded the profile and space,
   * which is why Send stays disabled until then.
   */
  senderId() {
    // The uid Firebase signed us in as. NOT derived from space + username:
    // mintFirebaseToken keys staff WITH a member record to their member GUID
    // and only staff without one to staff_{space}_{user}, and the rules
    // require senderId == request.auth.uid either way.
    return getSignedInUid();
  }

  isAnnouncement() {
    return this.state.kind === SEND_KINDS.ANNOUNCEMENT;
  }

  isGroup() {
    return this.state.kind === SEND_KINDS.GROUP;
  }

  /**
   * Whether the current send kind refuses Tiny Champions. Only a 1:1
   * conversation does: groups and broadcasts may include them.
   */
  tinyChampionsBlocked() {
    return this.state.kind === SEND_KINDS.CONVERSATION;
  }

  /**
   * Selected Tiny Champions. A 1:1 conversation is refused when this is
   * non-empty; they are contacted through whoever pays for them.
   */
  selectedTinyChampions() {
    const byId = {};
    this.props.allMembers.forEach(member => {
      byId[member.id] = member;
    });
    return this.state.memberOptions
      .map(option => byId[option.value])
      .filter(isTinyChampion);
  }

  /** Who to contact instead: the payer on the account. */
  billingOwnerNameFor(member) {
    const ownerId = billingOwnerIdOf(member);
    if (!ownerId) {
      return null;
    }
    const owner = this.props.allMembers.find(m => m.id === ownerId);
    return owner ? memberName(owner) : null;
  }

  /**
   * Who an announcement goes to, from the composer's own filters.
   *
   * Members picked explicitly win; otherwise the selected member list; with
   * neither it is the whole school. Returned as the member ids the fan-out
   * function expects, plus a label describing the choice for the app to show.
   */
  announcementAudience() {
    const picked = this.state.memberOptions.map(option => option.value);
    if (picked.length > 0) {
      return {
        memberIds: picked,
        label: `${picked.length} selected ${
          picked.length === 1 ? 'member' : 'members'
        }`,
      };
    }

    const list = this.state.listOption;
    if (list && list.ids) {
      return { memberIds: list.ids, label: list.label };
    }

    // Nothing chosen: the whole school, as the fan-out function defines it.
    return { memberIds: null, label: null };
  }

  /**
   * Who a conversation, group or broadcast goes to: the students picked,
   * or -- with none picked but a list chosen -- everyone in that list. The
   * same rule announcements already follow. Neither chosen means nobody: a
   * blank form must not quietly become a message to the whole school.
   *
   * When Tiny Champions are blocked for this kind, a list falls back
   * without them; the picker would not have offered them either.
   */
  recipientIds() {
    const picked = this.state.memberOptions.map(option => option.value);
    if (picked.length > 0) {
      return picked;
    }
    const list = this.state.listOption;
    if (!list || !list.ids) {
      return [];
    }
    if (!this.tinyChampionsBlocked()) {
      return list.ids;
    }
    const byId = indexMembersById(this.props.allMembers);
    return list.ids.filter(id => !isTinyChampion(byId[id]));
  }

  /** Whether the send would fall back to the list rather than a selection. */
  sendingToList() {
    return (
      !this.isAnnouncement() &&
      this.state.memberOptions.length < 1 &&
      this.recipientIds().length > 0
    );
  }

  /**
   * A photo or GIF chosen to go with the message. Checked and shrunk when
   * picked, so a file that cannot be sent says so before anything is sent.
   */
  pickAttachment = async event => {
    const file = event.target.files && event.target.files[0];
    // Cleared so the same file can be picked again after removing it.
    event.target.value = '';
    if (!file) {
      return;
    }

    this.setState({ preparingAttachment: true, attachmentError: null });
    try {
      const attachment = await prepareChatMedia(file);
      this.discardAttachment();
      this.setState({ attachment, preparingAttachment: false, sent: null });
    } catch (e) {
      this.setState({
        preparingAttachment: false,
        attachmentError: e.message || 'That file could not be attached.',
      });
    }
  };

  /** Drops the picked photo and frees the browser's copy of it. */
  discardAttachment = () => {
    const attachment = this.state.attachment;
    if (attachment && attachment.previewUrl) {
      URL.revokeObjectURL(attachment.previewUrl);
    }
    this.setState({ attachment: null });
  };

  handleSend = async () => {
    const senderId = this.senderId();
    if (!senderId) {
      return;
    }

    // An announcement goes to the school's own thread. Who actually receives
    // a copy is decided by the fan-out function from the audience sent with
    // the message: a member list, chosen members, or -- with neither -- the
    // whole school.
    if (this.isAnnouncement()) {
      const audience = this.announcementAudience();

      // Confirmed because it reaches many people at once and there is no way
      // to withdraw it from here. The audience is what is worth checking, so
      // it leads.
      const confirmed = await confirm(
        <span>
          <span>
            This will be posted to{' '}
            <strong>
              {audience.memberIds
                ? `${audience.memberIds.length} ${
                    audience.memberIds.length === 1 ? 'member' : 'members'
                  } (${audience.label})`
                : 'everyone'}
            </strong>{' '}
            at {this.props.spaceSlug}
            {audience.memberIds
              ? ''
              : ` -- around ${this.props.allMembers.length} members`}
            . It cannot be edited or taken back.
          </span>
        </span>,
        'Post announcement',
        'Cancel',
      );
      if (!confirmed) {
        return;
      }

      this.props.sendMessage({
        kind: SEND_KINDS.ANNOUNCEMENT,
        staffId: senderId,
        spaceSlug: this.props.spaceSlug,
        domain: FRANCHISE_DOMAIN,
        text: this.state.message.trim(),
        audienceMembers: audience.memberIds,
        audienceStatus: audience.label,
        ...(this.state.attachment ? { attachment: this.state.attachment } : {}),
      });
      return;
    }

    const recipients = this.recipientIds();
    if (recipients.length < 1) {
      return;
    }

    // Broadcasts are confirmed too: the recipient cannot reply, so a mistake
    // leaves them with no way to say so.
    if (this.state.kind === SEND_KINDS.BROADCAST) {
      const count = recipients.length;
      const confirmed = await confirm(
        <span>
          <span>
            This will be sent to {count} {count === 1 ? 'member' : 'members'} as
            a one-way message. They will see it, but{' '}
            <strong>cannot reply</strong>. It cannot be taken back.
          </span>
        </span>,
        'Send broadcast',
        'Cancel',
      );
      if (!confirmed) {
        return;
      }
    }

    this.props.sendMessage({
      // Each recipient gets their own 1:1 thread, so no one sees who else
      // was messaged. A broadcast additionally marks each thread one-way.
      kind: this.state.kind,
      groupName: this.state.groupName,
      memberIds: recipients,
      staffId: senderId,
      spaceSlug: this.props.spaceSlug,
      text: this.state.message.trim(),
      ...(this.state.attachment ? { attachment: this.state.attachment } : {}),
    });
  };

  /**
   * Fills in the students from a link -- the class Message Send in
   * Attendance passes everyone checked in, as ?members=id,id&group=name. Done
   * once, as soon as the roster is loaded, so it never overrides changes made
   * on the page. Ids not on the roster are dropped rather than shown as blank
   * picks.
   */
  prefillFromLink() {
    if (this.prefilled || this.props.allMembers.length === 0) {
      return;
    }
    this.prefilled = true;

    const search = this.props.location ? this.props.location.search : '';
    const params = new URLSearchParams(search || '');
    const ids = (params.get('members') || '').split(',').filter(Boolean);
    if (ids.length === 0) {
      return;
    }

    const byId = indexMembersById(this.props.allMembers);
    const memberOptions = Array.from(new Set(ids))
      .map(id => byId[id])
      .filter(Boolean)
      .sort(byName)
      .map(member => ({
        value: member.id,
        label: memberLabel(member),
        isTiny: isTinyChampion(member),
      }));
    const groupName = (params.get('group') || '').trim();

    this.setState({
      memberOptions,
      groupName,
      prefilledFrom: groupName || 'the class',
    });
  }

  componentDidMount() {
    this.prefillFromLink();
  }

  componentDidUpdate(prevProps) {
    this.prefillFromLink();

    // Only once a send has actually landed -- the text survives a failure so
    // it can be retried rather than being lost.
    if (
      this.props.lastSentAt &&
      this.props.lastSentAt !== prevProps.lastSentAt
    ) {
      // Stay on this page. Sending is usually one of several in a row, and
      // navigating to the thread list meant coming back here every time. The
      // toast reports the send instead.
      this.setState({ message: '', sent: this.describeSend() });
      this.discardAttachment();

      // Retired on a timer so a run of sends doesn't leave a stack of
      // confirmations on screen. Cleared on unmount, or this sets state on a
      // component that has gone.
      clearTimeout(this.dismissTimer);
      this.dismissTimer = setTimeout(
        () => this.setState({ sent: null }),
        TOAST_MILLIS,
      );
    }
  }

  componentWillUnmount() {
    clearTimeout(this.dismissTimer);
  }

  /**
   * What was just sent, in words: which feature, and who received it.
   *
   * Read from state at send time because the recipient selection is
   * deliberately NOT cleared after a send -- sending again to the same people
   * should need no re-picking -- so it is still accurate here.
   */
  describeSend() {
    const kind = KIND_LABELS[this.state.kind] || 'Message';

    const byId = indexMembersById(this.props.allMembers);
    const names = this.recipientIds().map(id => {
      const member = byId[id];
      return member ? memberName(member) : id;
    });

    // An announcement's audience is whatever the composer's filters resolved
    // to -- a member list, chosen members, or the whole school -- so the
    // toast reports the same thing the confirmation dialog did.
    if (this.isAnnouncement()) {
      const audience = this.announcementAudience();
      return {
        kind,
        to: audience.memberIds
          ? `${audience.memberIds.length} ${
              audience.memberIds.length === 1 ? 'member' : 'members'
            } (${audience.label})`
          : `everyone at ${this.props.spaceSlug || 'this school'}`,
      };
    }

    if (this.isGroup()) {
      const groupName = this.state.groupName.trim();
      return {
        kind,
        to: `${groupName} (${names.length} ${
          names.length === 1 ? 'member' : 'members'
        })`,
      };
    }

    // Sent to a whole list: name the list rather than reel off its members.
    if (this.sendingToList()) {
      return {
        kind,
        to: `${names.length} ${names.length === 1 ? 'member' : 'members'} (${
          this.state.listOption.label
        })`,
      };
    }

    return { kind, to: listNames(names) };
  }

  /**
   * Confirmation of the last send, bottom right.
   *
   * Fixed rather than inline so it reads as something that just happened and
   * does not shift the form under the cursor mid-typing. Suppressed while a
   * send error is showing, since the two would contradict each other.
   */
  renderSentToast() {
    const sent = this.state.sent;
    if (!sent || this.props.sendError) {
      return null;
    }

    return (
      <div
        // aria-live so it is announced rather than only seen: the form keeps
        // focus after a send, so a screen reader would otherwise miss it.
        role="status"
        aria-live="polite"
        style={{
          position: 'fixed',
          right: '1rem',
          bottom: '1rem',
          zIndex: 1050,
          maxWidth: '22rem',
        }}
      >
        <div className="alert alert-success alert-dismissible shadow mb-0">
          <button
            type="button"
            className="close"
            aria-label="Dismiss"
            onClick={() => this.setState({ sent: null })}
          >
            <span aria-hidden="true">&times;</span>
          </button>
          <strong>{sent.kind} sent</strong>
          <div>
            <small>to {sent.to}</small>
          </div>
        </div>
      </div>
    );
  }

  /**
   * Only shown when messaging is unavailable. A working connection says
   * nothing: the page itself is the confirmation, and naming the project it
   * connected to is of no use to the person sending a message.
   */
  renderConnectionStatus() {
    const config = getFirebaseConfig(this.props.space);
    if (!config) {
      return (
        <div className="alert alert-danger">
          Messaging is not set up for this space, so nothing can be sent. Ask an
          administrator to configure it.
        </div>
      );
    }

    if (!initialiseFirebase(this.props.space)) {
      return (
        <div className="alert alert-danger">
          Messaging could not start. Reload the page, and if it keeps happening,
          report it.
        </div>
      );
    }

    return null;
  }

  render() {
    // Routes are reachable by URL, so the page guards itself rather than
    // relying on the Send tab having hidden the button.
    if (!canUseConversations(this.props.profile, this.props.space)) {
      return (
        <div className="container-fluid leads">
          <div className="leadContents">
            <div className="options">
              <h4 className="title">New Message</h4>
              <p>{noConversationsAccessMessage(this.props.space)}</p>
            </div>
          </div>
        </div>
      );
    }

    const studentOptions = this.getStudentOptions();
    // An announcement whose filters leave nobody eligible must not be sent:
    // an empty audience is dropped on the way to Firestore, and the fan-out
    // function reads "no audience" as "the whole school" -- inactive members
    // included. So "send to nobody" would quietly become "send to everyone".
    const announcementAudienceEmpty =
      this.isAnnouncement() &&
      (() => {
        const ids = this.announcementAudience().memberIds;
        return ids !== null && ids.length === 0;
      })();

    const canSend =
      (this.isAnnouncement() || this.recipientIds().length > 0) &&
      !announcementAudienceEmpty &&
      // A group without a name shows as a blank row in everyone's list.
      (!this.isGroup() || this.state.groupName.trim() !== '') &&
      // Safeguarding: a Tiny Champion is not put in a 1:1 conversation. The
      // picker disables them for that kind, so this only catches a selection
      // that survived a change of list filter or send kind.
      (!this.tinyChampionsBlocked() ||
        this.selectedTinyChampions().length === 0) &&
      // Words, a photo, or both -- but not while a photo is still being read.
      (this.state.message.trim() !== '' || !!this.state.attachment) &&
      !this.state.preparingAttachment &&
      !this.props.sending &&
      !!this.senderId();

    return (
      <div className="container-fluid leads">
        {this.renderSentToast()}
        <StatusMessagesContainer />
        <div className="leadContents">
          <div className="options">
            <h4 className="title">New Message</h4>
            {this.renderConnectionStatus()}
            {/*
              Only blank the form on the first load. AppContainer refetches
              members every 30 seconds, and keying this on membersLoading
              alone tore the composer down mid-refresh -- losing focus, the
              picker selection and the caret while someone was typing.
            */}
            {this.props.membersLoading && this.props.allMembers.length === 0 ? (
              <ReactSpinner />
            ) : (
              <div>
                <div className="form-group">
                  <label htmlFor="conversation-kind">Send as</label>
                  <select
                    id="conversation-kind"
                    className="form-control"
                    value={this.state.kind}
                    onChange={e => this.setState({ kind: e.target.value })}
                  >
                    <option value={SEND_KINDS.CONVERSATION}>
                      Message &mdash; each student can reply
                    </option>
                    <option value={SEND_KINDS.GROUP}>
                      Group &mdash; one shared thread, everyone sees everyone
                    </option>
                    <option value={SEND_KINDS.BROADCAST}>
                      Broadcast &mdash; one-way, students cannot reply
                    </option>
                    <option value={SEND_KINDS.ANNOUNCEMENT}>
                      Announcement &mdash; posted to the whole school
                    </option>
                  </select>
                  {this.isAnnouncement() && (
                    <small className="text-muted">
                      Pick a member list (including a membership status) or
                      specific members to limit who receives it. Leave both
                      empty to post to every member of {this.props.spaceSlug}.
                    </small>
                  )}
                </div>
                <React.Fragment>
                  <div className="form-group">
                    <label htmlFor="conversation-list">
                      Filter by list <small>(optional)</small>
                    </label>
                    <Select
                      inputId="conversation-list"
                      value={this.state.listOption}
                      onChange={this.handleListChange}
                      options={this.getListOptions()}
                      placeholder="All members"
                      isClearable={true}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="conversation-student">
                      Students{' '}
                      <small>
                        ({this.state.memberOptions.length} selected of{' '}
                        {studentOptions.length} available)
                      </small>
                    </label>
                    {this.state.prefilledFrom &&
                      this.state.memberOptions.length > 0 && (
                        <div className="alert alert-info py-1 px-2 mb-2">
                          <small>
                            Filled in with everyone checked in to{' '}
                            <strong>{this.state.prefilledFrom}</strong>. Remove
                            anyone you don&rsquo;t want to message.
                          </small>
                        </div>
                      )}
                    {this.sendingToList() && (
                      <div className="alert alert-info py-1 px-2 mb-2">
                        <small>
                          No students selected &mdash; this will go to{' '}
                          <strong>
                            all {this.recipientIds().length} members in{' '}
                            {this.state.listOption.label}
                          </strong>
                          . Pick students to narrow it down.
                        </small>
                      </div>
                    )}
                    <Select
                      inputId="conversation-student"
                      value={this.state.memberOptions}
                      onChange={memberOptions =>
                        this.setState({ memberOptions: memberOptions || [] })
                      }
                      options={studentOptions}
                      placeholder="Search for students by name"
                      isMulti={true}
                      isClearable={true}
                      closeMenuOnSelect={false}
                      isOptionDisabled={option =>
                        option.isTiny && this.tinyChampionsBlocked()
                      }
                      noOptionsMessage={() => 'No matching students'}
                    />
                    {this.tinyChampionsBlocked() && (
                      <small className="text-muted">
                        Tiny Champions are listed but cannot be sent a private
                        message. Contact the person who pays for them instead,
                        or use a group or broadcast.
                      </small>
                    )}
                  </div>
                </React.Fragment>
                {announcementAudienceEmpty && (
                  <div className="alert alert-warning">
                    <strong>No one to send this to.</strong>
                    <div>
                      The selected list has no members in it. Choose a different
                      list or specific members.
                    </div>
                  </div>
                )}
                {this.tinyChampionsBlocked() &&
                  this.selectedTinyChampions().length > 0 && (
                    <div className="alert alert-danger">
                      <strong>
                        Tiny Champions cannot be messaged directly.
                      </strong>
                      <div>
                        Remove them from the selection and contact the person
                        who pays for them instead:
                      </div>
                      <ul className="mb-0">
                        {this.selectedTinyChampions().map(member => {
                          const owner = this.billingOwnerNameFor(member);
                          return (
                            <li key={member.id}>
                              {memberName(member)} &mdash;{' '}
                              {owner
                                ? `contact ${owner}`
                                : 'no billing owner on this record, check the member in GB Members'}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                {this.isGroup() && (
                  <div className="form-group">
                    <label htmlFor="conversation-group-name">Group name</label>
                    <input
                      id="conversation-group-name"
                      type="text"
                      className="form-control"
                      value={this.state.groupName}
                      onChange={e =>
                        this.setState({ groupName: e.target.value })
                      }
                      placeholder="e.g. Monday Advanced"
                    />
                  </div>
                )}
                <div className="form-group">
                  <label htmlFor="conversation-message">Message</label>
                  <textarea
                    id="conversation-message"
                    className="form-control"
                    rows="6"
                    value={this.state.message}
                    onChange={e =>
                      // Typing the next message retires the confirmation, so a
                      // stale "sent" banner can't sit above an unsent draft.
                      this.setState({ message: e.target.value, sent: null })
                    }
                  />
                  {this.state.attachment && (
                    <div className="composer-attachment">
                      <img
                        className="composer-attachment__thumb"
                        src={this.state.attachment.previewUrl}
                        alt="Photo to send"
                      />
                      <small className="text-muted">
                        {this.state.attachment.kind === 'gif' ? 'GIF' : 'Photo'}{' '}
                        will be sent with this message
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
                </div>
                <div className="form-group">
                  {this.props.sendError && (
                    <div className="alert alert-danger">
                      <strong>Message not sent.</strong>
                      <div>{this.props.sendError}</div>
                    </div>
                  )}
                  {/* A real button over a hidden file input, so it can be
                      reached from the keyboard like Send beside it. */}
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
                    disabled={
                      this.props.sending || this.state.preparingAttachment
                    }
                    onClick={() => this.filePicker && this.filePicker.click()}
                  >
                    <i className="fa fa-picture-o fa-fw" aria-hidden="true" />{' '}
                    {this.state.preparingAttachment
                      ? 'Reading photo...'
                      : 'Attach photo'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={this.handleSend}
                    disabled={!canSend}
                  >
                    {this.props.sending ? 'Sending...' : 'Send'}
                  </button>
                  {/* Back to the Messages page when opened from it. */}
                  <NavLink
                    to={
                      new URLSearchParams(
                        this.props.location ? this.props.location.search : '',
                      ).get('from') === 'Conversations'
                        ? '/Conversations'
                        : '/Send'
                    }
                    className="btn btn-link"
                  >
                    Cancel
                  </NavLink>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
}

export const NewConversationContainer = compose(
  connect(
    mapStateToProps,
    mapDispatchToProps,
  ),
  lifecycle({
    componentDidMount() {
      if (this.props.allMembers.length === 0 && !this.props.membersLoading) {
        this.props.fetchMembers({ memberInitialLoadComplete: false });
      }

      // The page draws its no-access message instead; don't start Firebase
      // for a school or person without messages.
      if (!canUseConversations(this.props.profile, this.props.space)) {
        return;
      }

      // Firestore rules reject an unauthenticated write, so get the Firebase
      // sign-in out of the way while the composer is being filled in rather
      // than discovering it is missing on the first Send.
      const app = initialiseFirebase(this.props.space);
      const username = this.props.profile && this.props.profile.username;
      if (app) {
        ensureFirebaseSignIn(app, identityKey(this.props.spaceSlug, username));
      }
    },
  }),
)(NewConversation);
