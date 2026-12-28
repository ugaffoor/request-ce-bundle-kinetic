import React, { Fragment, Component } from 'react';
import { connect } from 'react-redux';
import {
  compose,
  withState,
  lifecycle,
  withHandlers,
  withProps,
} from 'recompose';
import { fetchSubmission } from '@kineticdata/react';
import { actions } from '../../redux/modules/leads';
import { actions as memberActions } from '../../redux/modules/members';
import { actions as appActions } from '../../redux/modules/memberApp';
import { KappNavLink as NavLink } from 'common';
import $ from 'jquery';
import {
  contact_date_format,
  getTimezone,
  getLocalePreference,
  getReminderDate,
  gmt_format,
} from '../leads/LeadsUtils';
import DayPickerInput from 'react-day-picker/DayPickerInput';
import 'react-day-picker/lib/style.css';
import MomentLocaleUtils, {
  formatDate,
  parseDate,
} from 'react-day-picker/moment';
import lead_dtls from '../../images/lead_details.png';
import convert_to_member from '../../images/convert_to_member.png';
import phone from '../../images/phone.png';
import meeting from '../../images/calendar.png';
import meeting_completed from '../../images/calendarCompleted.png';
import meeting_noanswer from '../../images/calendarNoAnswer.png';
import mail from '../../images/mail.png';
import sms from '../../images/sms.png';
import in_person from '../../images/in_person.png';
import intro_class from '../../images/intro_class.png';
import cancel_class from '../../images/class_cancelled.png';
import free_class from '../../images/free_class.png';
import attended_class from '../../images/user-check.png';
import noshow_class from '../../images/no-show.png';
import { ReactComponent as EmailIcon } from '../../images/E-mail.svg';
import moment from 'moment-timezone';
import { getJson, formatPhone } from '../Member/MemberUtils';
import ReactTable from 'react-table';
import 'react-datetime/css/react-datetime.css';
import { StatusMessagesContainer } from '../StatusMessages';
import { actions as campaignActions } from '../../redux/modules/campaigns';
import { actions as settingsActions } from '../../redux/modules/settingsDatastore';
import { ModalContainer, ModalDialog } from 'react-modal-dialog-react16';
import { CallScriptModalContainer } from '../Member/CallScriptModalContainer';
import { SMSModalContainer } from '../Member/SMSModalContainer';
import { SetStatusModalContainer } from './SetStatusModalContainer';
import { MergeLeadsModal } from './MergeLeadsModal';
import { EmailsReceived } from '../Member/EmailsReceived';
import { Requests } from '../Member/Requests';
import { actions as errorActions } from '../../redux/modules/errors';
import { LeadSMS } from './LeadSMS';
import { ReactComponent as AttentionRequired } from '../../images/flag.svg';
import { ReactComponent as BinIcon } from '../../images/bin.svg';
import { ReactComponent as CancelClassIcon } from '../../images/cancel-class.svg';
import { confirm } from '../helpers/Confirmation';
import { getAttributeValue } from '../../lib/react-kinops-components/src/utils';
import { LeadOrders } from './LeadOrders';
import { actions as posActions } from '../../redux/modules/pos';
import ReactTooltip from 'react-tooltip';

const email_date_format = ['DD-MM-YYYY HH:mm', 'YYYY-MM-DDTHH:mm:ssZ'];
const CD_FORMATS = [
  'YYYY-MM-DD HH:mm',
  'YYYYMMDDTHH:mm:ssZ',
  'YYYY-MM-DDTHH:mm:ssZ',
];

const mapStateToProps = state => ({
  profile: state.member.kinops.profile,
  pathname: state.router.location.pathname,
  allLeads: state.member.leads.allLeads,
  leadsByDate: state.member.leads.leadsByDate,
  leadItem: state.member.leads.currentLead,
  campaignItem: state.member.campaigns.emailCampaignItem,
  campaignLoading: state.member.campaigns.emailCampaignLoading,
  currentLeadLoading: state.member.leads.currentLeadLoading,
  space: state.member.app.space,
  isSmsEnabled: state.member.app.isSmsEnabled,
  leadStatusValues: state.member.app.leadStatusValues,
  journeyTriggers: state.member.app.triggers,
  snippets: state.member.app.snippets,
  refundPOSTransactionInProgress:
    state.member.members.refundPOSTransactionInProgress,
  refundPOSTransactionID: state.member.members.refundPOSTransactionID,
});
const mapDispatchToProps = {
  fetchLead: actions.fetchCurrentLead,
  fetchCampaign: campaignActions.fetchEmailCampaign,
  updateLead: actions.updateLead,
  deleteLead: actions.deleteLead,
  fetchLeads: actions.fetchLeads,
  addNotification: errorActions.addNotification,
  setSystemError: errorActions.setSystemError,
  createJourneyEvent: settingsActions.createJourneyEvent,
  createTrialBooking: settingsActions.createTrialBooking,
  deleteTrialBooking: settingsActions.deleteTrialBooking,
  setSidebarDisplayType: appActions.setSidebarDisplayType,
  refundPOSTransaction: memberActions.refundPOSTransaction,
  refundPOSTransactionComplete: memberActions.refundPOSTransactionComplete,
  refundCashTransaction: memberActions.refundCashTransaction,
  updatePOSOrder: posActions.updatePOSOrder,
  incrementPOSStock: posActions.incrementPOSStock,
  deletePOSPurchasedItem: posActions.deletePOSPurchasedItem,
};

function convertContactType(type) {
  var label = type;
  switch (type) {
    case 'phone':
      label = 'Phone Call';
      break;
    case 'meeting':
      label = 'Meeting Call';
      break;
    case 'meeting_completed':
      label = 'Meeting Completed';
      break;
    case 'meeting_noanswer':
      label = 'Meeting No Answer';
      break;
    case 'meeting_cancelled':
      label = 'Cancelled Class';
      break;
    case 'email':
      label = 'Email';
      break;
    case 'sms':
      label = 'SMS';
      break;
    case 'in_person':
      label = 'In Person';
      break;
    case 'intro_class':
      label = 'Intro Class';
      break;
    case 'free_class':
      label = 'Free Class';
      break;
    case 'cancelled_class':
      label = 'Cancelled Class';
      break;
    case 'attended_class':
      label = 'Attended Class';
      break;
    case 'noshow_class':
      label = 'Class No Show';
      break;
    default:
      return label;
  }
  return label;
}

const Datetime = require('react-datetime');
const typeRank = {
  phone: 1,
  meeting: 1,
  meeting_completed: 2,
  meeting_noanswer: 2,
  meeting_cancelled: 2,
  email: 1,
  sms: 1,
  in_person: 1,
  intro_class: 1,
  free_class: 1,
  cancelled_class: 2,
  attended_class: 2,
  noshow_class: 2,
};

function getLatestHistory(history) {
  //console.log("# history = " + util.inspect(history));

  let sortedHistory = getJson(history)
    .slice()
    .sort(function(a, b) {
      const dateA = moment(a['contactDate'], CD_FORMATS);
      const dateB = moment(b['contactDate'], CD_FORMATS);

      // Primary: descending by date
      if (dateA.isBefore(dateB)) return 1;
      if (dateA.isAfter(dateB)) return -1;

      // Secondary: custom ranking
      const rankA = typeRank[a['contactMethod']] ?? 9999;
      const rankB = typeRank[b['contactMethod']] ?? 9999;

      return rankA - rankB;
    });

  return sortedHistory[0];
}

function getLatestIncomingAction(leadItem) {
  const candidates = [];

  getJson(leadItem.requestContent).forEach(r => {
    let dt = moment(r['Date'], 'YYYY-MM-DDTHH:mm:ssZ');
    if (!dt.isValid()) dt = moment(r['Date'], 'YYYY-MM-DDTHH:mm:sssZ');
    if (dt.isValid()) {
      candidates.push({ date: dt, note: `Request submitted: ${r['Form']}` });
    }
  });

  getJson(leadItem.emailsReceived).forEach(e => {
    var dt = moment(e['Received Date'], 'DD-MM-YYYY HH:mm');
    if (dt.isValid()) {
      dt.add(moment().utcOffset() * 60, 'seconds');
      candidates.push({ date: dt, note: `Email received: ${e['Subject']}` });
    }
  });

  getJson(leadItem.smsContent).forEach(s => {
    if (s.values && s.values['Direction'] === 'Inbound') {
      const dt = moment(s['createdAt']);
      if (dt.isValid()) {
        let content = '';
        try {
          content = JSON.parse(s.values['Content'])['Content'] || '';
        } catch (e) {}
        candidates.push({ date: dt, note: `SMS received: ${content}` });
      }
    }
  });

  /*  getJson(leadItem.values['History'])
    .filter(h => h['contactMethod'] === 'intro_class')
    .forEach(h => {
      const dt = moment(h['contactDate'], contact_date_format);
      if (dt.isValid()) {
        candidates.push({ date: dt, note: 'Intro Class created' });
      }
    }); */

  getJson(leadItem.emailsSent).forEach(e => {
    if (e['error'] && e['errorDate']) {
      const dt = moment(e['errorDate'], [
        'DD-MM-YYYY HH:mm',
        'YYYY-MM-DDTHH:mm:ssZ',
        'YYYY-MM-DD HH:mm',
      ]);
      if (dt.isValid()) {
        const errorDescriptions = {
          hard_bounce:
            "Permanent failure (invalid email, domain doesn't exist, etc.)",
          blocked: 'Delivery blocked by recipient server or policy',
          spam: 'Delivery blocked by recipient server or policy',
          invalid: 'Invalid recipient email address',
          unsubscribed: 'Recipient unsubscribed',
          invalid_email: 'Invalid Email',
        };
        const errorDesc = errorDescriptions[e['error']] || e['error'];
        candidates.push({
          date: dt,
          note: `Outgoing email failed: ${e['Subject']}\n${
            e['error']
          }: ${errorDesc}`,
        });
      }
    }
  });

  if (candidates.length === 0) return undefined;

  return candidates.sort((a, b) => {
    if (a.date.isBefore(b.date)) return 1;
    if (a.date.isAfter(b.date)) return -1;
    return 0;
  })[0];
}
const util = require('util');
export class LeadDetail extends Component {
  constructor(props) {
    super(props);
    this.saveLeadNote = this.props.saveLeadNote;
    this.saveRemoveLeadNote = this.props.saveRemoveLeadNote;
    this.saveCancelTrialNote = this.props.saveCancelTrialNote;
    this.saveCancelMeetingNote = this.props.saveCancelMeetingNote;

    this.saveStatus = this.props.saveStatus;
    moment.locale(
      this.props.profile.preferredLocale === null
        ? this.props.space.defaultLocale
        : this.props.profile.preferredLocale,
    );

    let profile = this.props.profile;
    let contactMethod = 'phone';
    let contactLabel = 'Phone Call';

    if (this.props.leadItem.values['Lead State'] === 'Converted') {
      contactMethod = 'attended_class';
      contactLabel = 'Attended Class';
    }
    let note = '';
    let contactDate = moment().format(contact_date_format);
    let latestHistory = getLatestHistory(this.props.leadItem.values['History']);
    let latestIncomingAction = getLatestIncomingAction(this.props.leadItem);
    this.handleDateChange = this.handleDateChange.bind(this);
    this.formatDeleteCell = this.formatDeleteCell.bind(this);

    let data = this.getData(this.props.leadItem);
    let columns = this.getColumns();

    this.state = {
      profile,
      contactMethod,
      contactLabel,
      note,
      contactDate,
      latestHistory,
      latestIncomingAction,
      data,
      columns,
      leadItem: this.props.leadItem,
      mergedLeadIds: [],
      showFollowUpModal: false,
      followUpReminderDateString: 'Tomorrow',
      followUpReminderDate:
        moment()
          .add(1, 'days')
          .format('YYYY-MM-DDTHH:mm:ss') + 'Z',
    };
  }

  UNSAFE_componentWillReceiveProps(nextProps) {
    this.setState({
      latestHistory: getLatestHistory(nextProps.leadItem.values['History']),
      latestIncomingAction: getLatestIncomingAction(nextProps.leadItem),
      data: this.getData(nextProps.leadItem),
      columns: this.getColumns(),
    });
  }

  handleContactMethodChange(method) {
    var label = convertContactType(method);
    this.setState({
      contactMethod: method,
      contactLabel: label,
    });
  }

  handleChange(key, event) {
    if (key === 'note') {
      this.setState({
        note: event.target.value,
      });
    }
  }

  handleDateChange(date) {
    this.setState({
      contactDate: moment(date).format(contact_date_format),
    });
  }

  saveNote() {
    if (
      !this.state.note ||
      !this.state.contactMethod ||
      !this.state.contactDate
    ) {
      return;
    }
    let newHistory = {
      submitter: this.state.profile.username,
      //    createdDate: moment().format("YYYY-MM-DD HH:mm"),
      note: this.state.note,
      contactMethod: this.state.contactMethod,
      contactDate: this.state.contactDate,
    };
    this.saveLeadNote(newHistory);
    this.setState({ note: '' });
  }

  getColumns() {
    const columns = [];
    columns.push({
      accessor: 'note',
      className: 'notes',
      Cell: row => this.formatNoteCell(row),
    });
    columns.push({
      accessor: 'contactMethod',
      width: 150,
      Cell: row => this.formatContactMethodCell(row),
    });
    columns.push({
      accessor: 'contactDate',
      width: 250,
      Cell: row =>
        moment
          .tz(
            row.original.contactDate,
            CD_FORMATS,
            getTimezone(
              this.props.profile.timezone,
              this.props.space.defaultTimezone,
            ),
          )
          .format('L h:mm A'),
    });
    columns.push({
      accessor: 'submitter',
      width: 200,
      Cell: row => this.formatSubmitterCell(row),
    });
    columns.push({
      accessor: 'submitter',
      width: 100,
      Cell: this.formatDeleteCell,
    });

    return columns;
  }

  getData(leadItem) {
    //    let histJson=getJson(leadItem.values['History']!==undefined ? leadItem.values['History'].replace(/\n/g, " ") : "");
    let histJson = getJson(leadItem.values['History']);
    if (
      histJson.length > 0 &&
      typeof histJson[0] === 'string' &&
      histJson[0].indexOf('. User Comment:') !== -1
    ) {
      //      histJson[0]=histJson[0].replace("User Comment:", "\",\"User Comment\":\"").replaceAll("[{","{").replaceAll("}]","}");
      histJson[0] = histJson[0].replace('[{', '{').replace('}]', '}');
      histJson[0] = getJson(histJson[0].replace(/\n/g, ' '));
    }
    let histories = histJson.map(history => {
      return {
        ...history,
      };
    });

    return histories.sort(function(a, b) {
      const dateA = moment(a['contactDate'], CD_FORMATS);
      const dateB = moment(b['contactDate'], CD_FORMATS);

      // Primary: descending by date
      if (dateA.isBefore(dateB)) return 1;
      if (dateA.isAfter(dateB)) return -1;

      // Secondary: custom ranking
      const rankA = typeRank[a['contactMethod']] ?? 9999;
      const rankB = typeRank[b['contactMethod']] ?? 9999;

      return rankB - rankA;
    });
  }

  formatContactMethodCell(row) {
    if (row.original.contactMethod === 'phone') {
      return (
        <span className="notesCell phone">
          <img src={phone} alt="Phone Call" />
          Phone Call
        </span>
      );
    } else if (row.original.contactMethod === 'meeting') {
      return (
        <span className="notesCell meeting">
          <img src={meeting} alt="Meeting" />
          Meeting Call
        </span>
      );
    } else if (row.original.contactMethod === 'meeting_completed') {
      return (
        <span className="notesCell meeting_completed">
          <img src={meeting_completed} alt="Meeting Completed" />
          Meeting Completed
        </span>
      );
    } else if (row.original.contactMethod === 'meeting_noanswer') {
      return (
        <span className="notesCell meeting_noanswer">
          <img src={meeting_noanswer} alt="Meeting No Answer" />
          Meeting No Answer
        </span>
      );
    } else if (row.original.contactMethod === 'email') {
      return (
        <span className="notesCell email">
          <img src={mail} alt="Email" />
          Email
        </span>
      );
    } else if (row.original.contactMethod === 'sms') {
      return (
        <span className="notesCell sms">
          <img src={sms} alt="SMS" />
          SMS
        </span>
      );
    } else if (row.original.contactMethod === 'in_person') {
      return (
        <span className="notesCell in-person">
          <img src={in_person} alt="In Person" />
          In Person
        </span>
      );
    } else if (row.original.contactMethod === 'intro_class') {
      return (
        <span className="notesCell intro_class">
          <img src={intro_class} alt="Intro Class" />
          Intro Class
        </span>
      );
    } else if (row.original.contactMethod === 'free_class') {
      return (
        <span className="notesCell free_class">
          <img src={free_class} alt="Free Class" />
          Free Class
        </span>
      );
    } else if (row.original.contactMethod === 'cancelled_class') {
      return (
        <span className="notesCell cancelled_class">
          <img src={cancel_class} alt="Cancelled Class" />
          Cancelled Class
        </span>
      );
    } else if (row.original.contactMethod === 'attended_class') {
      return (
        <span className="notesCell attended_class">
          <img src={attended_class} alt="Attended Class" />
          Attended Class
        </span>
      );
    } else if (row.original.contactMethod === 'noshow_class') {
      return (
        <span className="notesCell noshow_class">
          <img src={noshow_class} alt="Class No Show" />
          Class No Show
        </span>
      );
    } else {
      return <span className="notesCell">{row.original.contactMethod}</span>;
    }
  }

  formatNoteCell(row) {
    if (!row.original.note) {
      return '';
    }

    return row.original.note.replaceAll('<br>', ' ');
  }
  formatSubmitterCell(row) {
    if (!row.original.submitter) {
      return '';
    }

    return row.original.submitter;
  }
  formatDeleteCell(cellInfo) {
    return (
      <span>
        {' '}
        {cellInfo.original.contactMethod === 'intro_class' &&
          moment(cellInfo.original.contactDate, CD_FORMATS).isAfter(
            moment(),
          ) && (
            <span
              className="cancelTrial"
              onClick={async e => {
                console.log(
                  e.currentTarget.getAttribute('noteDate') +
                    ' ' +
                    e.currentTarget.getAttribute('noteType'),
                );
                if (
                  await confirm(
                    <span>
                      <span>
                        Are you sure you want to CANCEL this Trial Class?
                      </span>
                      <table>
                        <tbody>
                          <tr>
                            <td>Date:</td>
                            <td>
                              {moment
                                .tz(
                                  cellInfo.original.contactDate,
                                  CD_FORMATS,
                                  getTimezone(
                                    this.props.profile.timezone,
                                    this.props.space.defaultTimezone,
                                  ),
                                )
                                .format('lll')}
                            </td>
                          </tr>
                          <tr>
                            <td>Type:</td>
                            <td>
                              {convertContactType(
                                cellInfo.original.contactMethod,
                              )}
                            </td>
                          </tr>
                          <tr>
                            <td>Note:</td>
                            <td>{cellInfo.original.note}</td>
                          </tr>
                          <tr>
                            <td>Reason:</td>
                            <td>
                              <textarea id="cancelTrialReason"> </textarea>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </span>,
                  )
                ) {
                  let history = getJson(this.state.leadItem.values['History']);
                  let historyItem = history.filter(element => {
                    return (
                      element.contactDate === cellInfo.original.contactDate &&
                      element.contactMethod ===
                        cellInfo.original.contactMethod &&
                      element.note === cellInfo.original.note
                    );
                  });
                  historyItem[0].contactMethod = 'cancelled_class';
                  historyItem[0].note =
                    historyItem[0].note +
                    '<br> Trial Class:' +
                    moment
                      .tz(
                        historyItem[0].contactDate,
                        CD_FORMATS,
                        getTimezone(
                          this.props.profile.timezone,
                          this.props.space.defaultTimezone,
                        ),
                      )
                      .format('L h:mm A');
                  historyItem[0].note =
                    historyItem[0].note +
                    '<br> Class Cancelled:' +
                    moment().format('lll');
                  if (
                    $('#cancelTrialReason')
                      .val()
                      .trim() !== ''
                  ) {
                    historyItem[0].note =
                      historyItem[0].note +
                      '<br> Reason:' +
                      $('#cancelTrialReason')
                        .val()
                        .trim();
                  }
                  console.log(history);
                  this.saveCancelTrialNote(
                    history,
                    cellInfo.original.contactMethod,
                    cellInfo.original.contactDate,
                    cellInfo.original.note,
                  );
                }
              }}
            >
              <CancelClassIcon className="icon icon-svg" />
            </span>
          )}
        {cellInfo.original.contactMethod === 'free_class' &&
          moment(cellInfo.original.contactDate, CD_FORMATS).isAfter(
            moment(),
          ) && (
            <span
              className="cancelTrial"
              onClick={async () => {
                if (
                  await confirm(
                    <span>
                      <span>
                        Are you sure you want to CANCEL this Free Class?
                      </span>
                      <table>
                        <tbody>
                          <tr>
                            <td>Date:</td>
                            <td>
                              {moment
                                .tz(
                                  cellInfo.original.contactDate,
                                  CD_FORMATS,
                                  getTimezone(
                                    this.props.profile.timezone,
                                    this.props.space.defaultTimezone,
                                  ),
                                )
                                .format('lll')}
                            </td>
                          </tr>
                          <tr>
                            <td>Type:</td>
                            <td>
                              {convertContactType(
                                cellInfo.original.contactMethod,
                              )}
                            </td>
                          </tr>
                          <tr>
                            <td>Note:</td>
                            <td>{cellInfo.original.note}</td>
                          </tr>
                          <tr>
                            <td>Reason:</td>
                            <td>
                              <textarea id="cancelFreeClassReason"> </textarea>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </span>,
                  )
                ) {
                  let history = getJson(this.state.leadItem.values['History']);
                  let historyItem = history.filter(element => {
                    return (
                      element.contactDate === cellInfo.original.contactDate &&
                      element.contactMethod ===
                        cellInfo.original.contactMethod &&
                      element.note === cellInfo.original.note
                    );
                  });
                  historyItem[0].contactMethod = 'cancelled_class';
                  historyItem[0].note =
                    historyItem[0].note +
                    '<br> Free Class:' +
                    moment
                      .tz(
                        historyItem[0].contactDate,
                        CD_FORMATS,
                        getTimezone(
                          this.props.profile.timezone,
                          this.props.space.defaultTimezone,
                        ),
                      )
                      .format('L h:mm A');
                  historyItem[0].note =
                    historyItem[0].note +
                    '<br> Class Cancelled:' +
                    moment().format('lll');
                  if (
                    $('#cancelFreeClassReason')
                      .val()
                      .trim() !== ''
                  ) {
                    historyItem[0].note =
                      historyItem[0].note +
                      '<br> Reason:' +
                      $('#cancelFreeClassReason')
                        .val()
                        .trim();
                  }
                  this.saveCancelTrialNote(
                    history,
                    cellInfo.original.contactMethod,
                    cellInfo.original.contactDate,
                    cellInfo.original.note,
                  );
                }
              }}
            >
              <CancelClassIcon className="icon icon-svg" />
            </span>
          )}
        {cellInfo.original.contactMethod === 'meeting' &&
          moment(cellInfo.original.contactDate, CD_FORMATS).isAfter(
            moment(),
          ) && (
            <span
              className="cancelMeeting"
              onClick={async e => {
                console.log(
                  e.currentTarget.getAttribute('noteDate') +
                    ' ' +
                    e.currentTarget.getAttribute('noteType'),
                );
                if (
                  await confirm(
                    <span>
                      <span>
                        Are you sure you want to CANCEL this Meeting Call?
                      </span>
                      <table>
                        <tbody>
                          <tr>
                            <td>Date:</td>
                            <td>
                              {moment
                                .tz(
                                  cellInfo.original.contactDate,
                                  CD_FORMATS,
                                  getTimezone(
                                    this.props.profile.timezone,
                                    this.props.space.defaultTimezone,
                                  ),
                                )
                                .format('lll')}
                            </td>
                          </tr>
                          <tr>
                            <td>Type:</td>
                            <td>
                              {convertContactType(
                                cellInfo.original.contactMethod,
                              )}
                            </td>
                          </tr>
                          <tr>
                            <td>Note:</td>
                            <td>{cellInfo.original.note}</td>
                          </tr>
                          <tr>
                            <td>Reason:</td>
                            <td>
                              <textarea id="cancelMeetingReason"> </textarea>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </span>,
                  )
                ) {
                  let history = getJson(this.state.leadItem.values['History']);
                  let historyItem = history.filter(element => {
                    return (
                      element.contactDate === cellInfo.original.contactDate &&
                      element.contactMethod ===
                        cellInfo.original.contactMethod &&
                      element.note === cellInfo.original.note
                    );
                  });
                  historyItem[0].contactMethod = 'meeting_cancelled';
                  historyItem[0].note =
                    historyItem[0].note +
                    '<br> Meeting Scheduled:' +
                    moment
                      .tz(
                        historyItem[0].contactDate,
                        CD_FORMATS,
                        getTimezone(
                          this.props.profile.timezone,
                          this.props.space.defaultTimezone,
                        ),
                      )
                      .format('L h:mm A');
                  historyItem[0].note =
                    historyItem[0].note +
                    '<br> Meeting Cancelled:' +
                    moment().format('lll');
                  if (
                    $('#cancelMeetingReason')
                      .val()
                      .trim() !== ''
                  ) {
                    historyItem[0].note =
                      historyItem[0].note +
                      '<br> Reason:' +
                      $('#cancelMeetingReason')
                        .val()
                        .trim();
                  }
                  console.log(history);
                  this.saveCancelMeetingNote(
                    history,
                    cellInfo.original.contactMethod,
                    cellInfo.original.contactDate,
                    cellInfo.original.note,
                  );
                }
              }}
            >
              <CancelClassIcon className="icon icon-svg" />
            </span>
          )}
        <span
          className="deleteNote"
          onClick={async e => {
            console.log(
              e.currentTarget.getAttribute('noteDate') +
                ' ' +
                e.currentTarget.getAttribute('noteType'),
            );
            if (
              await confirm(
                <span>
                  <span>Are you sure you want to DELETE this Note?</span>
                  <table>
                    <tbody>
                      <tr>
                        <td>Date:</td>
                        <td>
                          {moment
                            .tz(
                              cellInfo.original.contactDate,
                              CD_FORMATS,
                              getTimezone(
                                this.props.profile.timezone,
                                this.props.space.defaultTimezone,
                              ),
                            )
                            .format('lll')}
                        </td>
                      </tr>
                      <tr>
                        <td>Type:</td>
                        <td>
                          {convertContactType(cellInfo.original.contactMethod)}
                        </td>
                      </tr>
                      <tr>
                        <td>Note:</td>
                        <td>{cellInfo.original.note}</td>
                      </tr>
                    </tbody>
                  </table>
                </span>,
              )
            ) {
              let history = getJson(this.state.leadItem.values['History']);
              history = history.filter(element => {
                return !(
                  element.contactDate === cellInfo.original.contactDate &&
                  element.contactMethod === cellInfo.original.contactMethod &&
                  element.note === cellInfo.original.note
                );
              });
              console.log(history);
              this.saveRemoveLeadNote(history);
            }
          }}
        >
          <BinIcon className="icon icon-svg" />
        </span>
      </span>
    );
  }

  render() {
    const waiverForms = [
      'Adults Registration',
      'Kids Registration',
      'Mens Registration',
      'Pink Team Registration',
    ];
    const waiverSubmission = getJson(this.props.leadItem.requestContent).find(
      r => waiverForms.includes(r.Form),
    );
    const showWaiver = this.props.leadItem.values['Status'] !== 'Converted';
    const duplicateLeads = (this.props.allLeads || []).filter(
      l =>
        l.id !== this.props.leadItem.id &&
        !this.state.mergedLeadIds.includes(l.id) &&
        (l.values['Lead State'] || '') !== 'Converted' &&
        (l.values['First Name'] || '').trim() ===
          (this.props.leadItem.values['First Name'] || '').trim() &&
        (l.values['Last Name'] || '').trim() ===
          (this.props.leadItem.values['Last Name'] || '').trim(),
    );
    return (
      <div
        className={
          this.props.leadItem.values['Lead State'] === 'Converted'
            ? 'container-fluid converted'
            : 'container-fluid'
        }
        id="noteDetailDiv"
      >
        <StatusMessagesContainer />
        <div className="card">
          {this.props.showNewReplyModal &&
            this.state.latestIncomingAction !== undefined && (
              <ModalContainer
                onClose={() => this.props.setShowNewReplyModal(false)}
              >
                <ModalDialog
                  onClose={() => this.props.setShowNewReplyModal(false)}
                  style={{ top: '30%', left: '35%' }}
                >
                  <h4>New Reply Received</h4>
                  <p style={{ margin: '16px 0', whiteSpace: 'pre-line' }}>
                    {this.state.latestIncomingAction.note}
                  </p>
                  <div style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        this.props.updateIsNewReplyReceived();
                        this.props.setShowNewReplyModal(false);
                      }}
                    >
                      Acknowledge
                    </button>
                  </div>
                </ModalDialog>
              </ModalContainer>
            )}
          <div className="card-body" style={{ padding: '20px' }}>
            <div className="row">
              <div className="col-md-8 text-center">
                <span className="float-md-left">
                  <div
                    style={{
                      fontFamily: 'Arial-BoldMT, "Arial Bold", Arial',
                      fontWeight: '700',
                      fontStyle: 'normal',
                      fontSize: '24px',
                      color: '#333333',
                    }}
                  >
                    {this.props.leadItem.values['First Name']}
                    &nbsp;
                    {this.props.leadItem.values['Last Name']}
                    {(this.props.leadItem.values['Parent or Guardian'] !==
                      undefined ||
                      this.props.leadItem.values['Parent or Guardian'] !==
                        null) &&
                    this.props.leadItem.values['ParentMember'] !== undefined &&
                    this.props.leadItem.values['ParentMember'] !== null ? (
                      <span>
                        <NavLink
                          to={`/Member/${
                            this.props.leadItem.values['ParentMember']
                          }`}
                          className={'nav-link icon-wrapper'}
                          activeClassName="active"
                          style={{ display: 'inline' }}
                        >
                          &nbsp;(
                          {this.props.leadItem.values['Parent or Guardian']})
                        </NavLink>
                      </span>
                    ) : null}
                    {(this.props.leadItem.values['Parent or Guardian'] !==
                      undefined ||
                      this.props.leadItem.values['Parent or Guardian'] !==
                        null) &&
                    this.props.leadItem.values['ParentLead'] !== undefined &&
                    this.props.leadItem.values['ParentLead'] !== null ? (
                      <span>
                        <NavLink
                          to={`/LeadDetail/${
                            this.props.leadItem.values['ParentLead']
                          }`}
                          className={'nav-link icon-wrapper'}
                          activeClassName="active"
                          style={{ display: 'inline' }}
                        >
                          &nbsp;(
                          {this.props.leadItem.values['Parent or Guardian']})
                        </NavLink>
                      </span>
                    ) : null}
                    {this.props.leadItem.values['Parent or Guardian'] !==
                      undefined &&
                    this.props.leadItem.values['Parent or Guardian'] !== null &&
                    (this.props.leadItem.values['ParentLead'] === undefined ||
                      this.props.leadItem.values['ParentLead'] === null) &&
                    (this.props.leadItem.values['ParentMember'] === undefined ||
                      this.props.leadItem.values['ParentMember'] === null) ? (
                      <span>
                        &nbsp;(
                        {this.props.leadItem.values['Parent or Guardian']})
                      </span>
                    ) : null}
                    -&nbsp;[
                    {this.props.leadItem.values['Status']}]
                  </div>
                  <div className="iconItem">
                    <img
                      src={phone}
                      alt="Phone"
                      style={{ border: 'none', marginRight: '5px' }}
                    />
                    <span>{this.props.leadItem.values['Phone Number']}</span>
                  </div>
                  <div
                    className={
                      this.props.leadItem.values['Opt-Out'] === 'YES'
                        ? 'iconItem optOut'
                        : 'iconItem'
                    }
                    data-for="emailTip"
                    content=""
                    data-tip={
                      this.props.leadItem.values['Opt-Out'] === 'YES'
                        ? 'This lead has the Opt-Out value set and will not be included in Email/SMS campaigns. Direct emails will be sent.'
                        : ''
                    }
                  >
                    <EmailIcon className="icon icon-svg" />

                    <span className="value">
                      <NavLink
                        to={`/NewEmailCampaign/lead/${this.props.leadItem.id}`}
                      >
                        {this.props.leadItem.values['Email']}
                      </NavLink>
                    </span>

                    <ReactTooltip
                      id="emailTip"
                      place="bottom"
                      variant="info"
                      getContent={() => {
                        return;
                      }}
                    />
                  </div>
                </span>
                <span className="setStatus">
                  <a
                    onClick={e => this.props.setShowSetStatusModal(true)}
                    className="btn btn-primary"
                    style={{ marginLeft: '10px', color: 'white' }}
                  >
                    Set Status
                  </a>
                  {this.props.showSetStatusModal && (
                    <SetStatusModalContainer
                      submission={this.props.leadItem}
                      target="Leads"
                      setShowSetStatusModal={this.props.setShowSetStatusModal}
                      setLeadStatus={this.props.saveStatus}
                      profile={this.props.profile}
                      space={this.props.space}
                      leadStatusValues={this.props.leadStatusValues}
                    />
                  )}
                  {duplicateLeads.length > 0 && (
                    <a
                      onClick={() => this.props.setShowMergeLeadsModal(true)}
                      className="btn btn-warning"
                      style={{ marginLeft: '10px', color: 'white' }}
                    >
                      Merge Leads
                    </a>
                  )}
                  {this.props.showMergeLeadsModal && (
                    <MergeLeadsModal
                      currentLead={this.props.leadItem}
                      duplicateLeads={duplicateLeads}
                      updateLead={this.props.updateLead}
                      deleteLead={this.props.deleteLead}
                      allLeads={this.props.allLeads}
                      leadsByDate={this.props.leadsByDate}
                      profile={this.props.profile}
                      addNotification={this.props.addNotification}
                      onClose={() => this.props.setShowMergeLeadsModal(false)}
                      onMergeComplete={id => {
                        this.setState(s => ({
                          mergedLeadIds: [...s.mergedLeadIds, id],
                        }));
                        this.props.fetchLeads();
                      }}
                    />
                  )}
                </span>
              </div>
              <div className="col-md-4 text-center followup">
                <span className="float-md-right">
                  <div
                    type="button"
                    className="attentionRequired"
                    onClick={e => {
                      this.props.updateAttentionRequired();
                    }}
                  >
                    <AttentionRequired className={'attention icon icon-svg'} />
                  </div>
                  <NavLink to={`/LeadEdit/${this.props.leadItem['id']}`}>
                    <img
                      src={lead_dtls}
                      alt="Lead Details"
                      style={{ border: 'none', marginRight: '20px' }}
                      title="Lead Details"
                    />
                  </NavLink>
                  {this.props.leadItem.values['Lead State'] !== 'Converted' && (
                    <NavLink to={`/NewMember/${this.props.leadItem['id']}`}>
                      <img
                        src={convert_to_member}
                        alt="Convert to Member"
                        style={{ border: 'none', marginRight: '20px' }}
                        title="Convert to Member"
                      />
                    </NavLink>
                  )}
                  <button
                    className="btn btn-primary followup_button followup_image"
                    style={{
                      backgroundColor: '#4d5059',
                      height: '45px',
                      width: '100px',
                      textAlign: 'center',
                      lineHeight: 'unset !important',
                    }}
                    title="Set Followup date"
                    onClick={() =>
                      this.setState({
                        showFollowUpModal: true,
                        followUpReminderDateString: 'Tomorrow',
                        followUpReminderDate:
                          moment()
                            .add(1, 'days')
                            .format('YYYY-MM-DDTHH:mm:ss') + 'Z',
                      })
                    }
                  >
                    Follow Up
                    <br />
                    {this.state.leadItem &&
                    this.state.leadItem.values['Reminder Date']
                      ? moment(
                          this.state.leadItem.values['Reminder Date'],
                          'YYYY-MM-DDTHH:mm:ssZ',
                        ).format('L')
                      : 'None'}
                  </button>
                </span>
              </div>
            </div>
          </div>
        </div>
        <div id="notesDiv" className="card">
          <div className="card-header">
            <p className="label">
              <b>Contact Notes</b>
            </p>
            <ul
              className="nav nav-tabs card-header-tabs contact-methods"
              role="tablist"
            >
              <li className="nav-item label">Method:</li>
              <li className="nav-item icon phone">
                <a
                  className="nav-link active"
                  title="Phone Contact"
                  data-toggle="tab"
                  href="#method"
                  id="phone_tab"
                  role="tab"
                  aria-controls="contact_method"
                  aria-selected="true"
                  onClick={() => this.handleContactMethodChange('phone')}
                >
                  <img
                    src={phone}
                    alt="Phone Call"
                    style={{ border: 'none' }}
                  />
                </a>
              </li>
              <li className="nav-item icon email">
                <a
                  className="nav-link"
                  title="Email Contact"
                  data-toggle="tab"
                  href="#method"
                  id="mail_tab"
                  role="tab"
                  aria-controls="contact_method"
                  onClick={() => this.handleContactMethodChange('email')}
                >
                  <img src={mail} alt="Email" style={{ border: 'none' }} />
                </a>
              </li>
              <li className="nav-item icon sms">
                <a
                  className="nav-link"
                  title="SMS Contact"
                  data-toggle="tab"
                  href="#method"
                  id="sms_tab"
                  role="tab"
                  aria-controls="contact_method"
                  onClick={() => this.handleContactMethodChange('sms')}
                >
                  <img src={sms} alt="SMS" style={{ border: 'none' }} />
                </a>
              </li>
              <li className="nav-item icon person">
                <a
                  className="nav-link"
                  title="In Person Contact"
                  data-toggle="tab"
                  href="#method"
                  id="person_tab"
                  role="tab"
                  aria-controls="contact_method"
                  onClick={() => this.handleContactMethodChange('in_person')}
                >
                  <img
                    src={in_person}
                    alt="In Person"
                    style={{ border: 'none' }}
                  />
                </a>
              </li>
              <li className="nav-item icon intro_class">
                <a
                  className="nav-link"
                  title="Introductory Class"
                  data-toggle="tab"
                  href="#method"
                  id="intro_tab"
                  role="tab"
                  aria-controls="contact_method"
                  onClick={() => this.handleContactMethodChange('intro_class')}
                >
                  <img
                    src={intro_class}
                    alt="Intro Class"
                    style={{ border: 'none' }}
                  />
                </a>
              </li>
              <li className="nav-item icon free_class">
                <a
                  className="nav-link"
                  title="Free Class"
                  data-toggle="tab"
                  href="#method"
                  id="free_tab"
                  role="tab"
                  aria-controls="contact_method"
                  onClick={() => this.handleContactMethodChange('free_class')}
                >
                  <img
                    src={free_class}
                    alt="Free Class"
                    style={{ border: 'none' }}
                  />
                </a>
              </li>
              <li className="nav-item icon attended_class">
                <a
                  className="nav-link"
                  title="Attended Class"
                  data-toggle="tab"
                  href="#method"
                  id="attended_tab"
                  role="tab"
                  aria-selected={
                    this.props.leadItem.values['Lead State'] === 'Converted'
                      ? 'true'
                      : ''
                  }
                  aria-controls="contact_method"
                  onClick={() =>
                    this.handleContactMethodChange('attended_class')
                  }
                >
                  <img
                    src={attended_class}
                    alt="Attended Class"
                    style={{ border: 'none' }}
                  />
                </a>
              </li>
              <li className="nav-item icon noshow_class">
                <a
                  className="nav-link"
                  title="Class No Show"
                  data-toggle="tab"
                  href="#method"
                  id="attended_tab"
                  role="tab"
                  aria-controls="contact_method"
                  onClick={() => this.handleContactMethodChange('noshow_class')}
                >
                  <img
                    src={noshow_class}
                    alt="Class No Show"
                    style={{ border: 'none' }}
                  />
                </a>
              </li>
              {getAttributeValue(this.props.space, 'Allow Meeting Calls') ===
                'YES' && (
                <li className="nav-item icon meeting">
                  <a
                    className="nav-link"
                    title="Meeting Appointment"
                    data-toggle="tab"
                    href="#method"
                    id="meeting_tab"
                    role="tab"
                    aria-controls="contact_method"
                    aria-selected="true"
                    onClick={() => this.handleContactMethodChange('meeting')}
                  >
                    <img
                      src={meeting}
                      alt="Meeting"
                      style={{ border: 'none' }}
                    />
                  </a>
                </li>
              )}
              {getAttributeValue(this.props.space, 'Allow Meeting Calls') ===
                'YES' && (
                <li className="nav-item icon meeting_completed">
                  <a
                    className="nav-link"
                    title="Meeting Appointment Completed"
                    data-toggle="tab"
                    href="#method"
                    id="meeting_completed_tab"
                    role="tab"
                    aria-controls="contact_method"
                    aria-selected="true"
                    onClick={() =>
                      this.handleContactMethodChange('meeting_completed')
                    }
                  >
                    <img
                      src={meeting_completed}
                      alt="Meeting Completed"
                      style={{ border: 'none' }}
                    />
                  </a>
                </li>
              )}
              {getAttributeValue(this.props.space, 'Allow Meeting Calls') ===
                'YES' && (
                <li className="nav-item icon meeting_noanswer">
                  <a
                    className="nav-link"
                    title="Meeting Appointment No Answer"
                    data-toggle="tab"
                    href="#method"
                    id="meeting_noanswer_tab"
                    role="tab"
                    aria-controls="contact_method"
                    aria-selected="true"
                    onClick={() =>
                      this.handleContactMethodChange('meeting_noanswer')
                    }
                  >
                    <img
                      src={meeting_noanswer}
                      alt="Meeting No Answer"
                      style={{ border: 'none' }}
                    />
                  </a>
                </li>
              )}
            </ul>
            <ul
              className="nav nav-tabs card-header-tabs pull-left contact-method-select"
              role="tablist"
            >
              <li className="nav-item label">{this.state.contactLabel}</li>
              <li className="nav-item date">
                <Datetime
                  className="float-right"
                  dateFormat="L"
                  onChange={this.handleDateChange}
                  defaultValue={moment()}
                />
                {this.state.contactDate === 'Invalid date' && (
                  <span className="invaliddate">Invalid Date</span>
                )}
              </li>
              <li className="sendEmail">
                <NavLink
                  to={`/NewEmailCampaign/lead/${this.props.leadItem['id']}`}
                  className="btn btn-primary"
                >
                  Send Email
                </NavLink>
              </li>
              <li className="sendSMS">
                <a
                  onClick={e => this.props.setShowSMSModal(true)}
                  className="btn btn-primary"
                  style={{ marginLeft: '10px', color: 'white' }}
                  disabled={!this.props.isSmsEnabled}
                >
                  Send SMS
                </a>
                {this.props.showSMSModal && (
                  <SMSModalContainer
                    submission={this.props.leadItem}
                    space={this.props.space}
                    profile={this.props.profile}
                    target="Leads"
                    setShowSMSModal={this.props.setShowSMSModal}
                  />
                )}
              </li>
              <li className="viewScript">
                <a
                  onClick={e => this.props.setShowCallScriptModal(true)}
                  className="btn btn-primary"
                  style={{ marginLeft: '10px', color: 'white' }}
                >
                  View Call Scripts
                </a>
                {this.props.showCallScriptModal && (
                  <CallScriptModalContainer
                    scriptTarget="Leads"
                    setShowCallScriptModal={this.props.setShowCallScriptModal}
                    member={this.props.leadItem}
                    profile={this.props.profile}
                    space={this.props.space}
                  />
                )}
              </li>
              {showWaiver && (
                <li className="viewWaiver">
                  {waiverSubmission ? (
                    <a
                      href={waiverSubmission.url}
                      className="btn btn-primary"
                      style={{ marginLeft: '10px', color: 'white' }}
                    >
                      View Waiver
                    </a>
                  ) : (
                    <a
                      onClick={() => this.props.setShowWaiverModal(true)}
                      className="btn btn-primary"
                      style={{ marginLeft: '10px', color: 'white' }}
                    >
                      Waiver
                    </a>
                  )}
                </li>
              )}
            </ul>
          </div>
          <div className="card-body">
            <div className="tab-content">
              <div
                className="tab-pane fade show active"
                id="method"
                role="tabpanel"
                aria-labelledby="contact_method"
              >
                <div className="row">
                  <div className="col-sm-11">
                    <textarea
                      id="notes"
                      rows="5"
                      value={this.state.note}
                      onChange={e => this.handleChange('note', e)}
                      placeholder="Start Typing..."
                    />
                  </div>
                  <div className="col-sm-1 notesButton">
                    <button
                      type="button"
                      id="saveNote"
                      className="btn btn-primary btn-block saveNote"
                      disabled={
                        this.state.note === '' ||
                        this.state.contactDate === 'Invalid date'
                      }
                      onClick={async e => {
                        if (this.state.contactMethod === 'intro_class') {
                          if (
                            await confirm(
                              <span>
                                <span>
                                  Are you sure you want to schedule this Intro?
                                  Note, the note will be visible to the Lead.
                                </span>
                                <table>
                                  <tbody>
                                    <tr>
                                      <td>Intro Date:</td>
                                      <td>
                                        {moment(
                                          this.state.contactDate,
                                          'YYYY-MM-DD HH:mm',
                                        ).format('lll')}
                                      </td>
                                    </tr>
                                    <tr>
                                      <td>Note:</td>
                                      <td>{this.state.note}</td>
                                    </tr>
                                  </tbody>
                                </table>
                              </span>,
                            )
                          ) {
                            this.saveNote();
                          }
                        } else if (this.state.contactMethod === 'free_class') {
                          if (
                            await confirm(
                              <span>
                                <span>
                                  Are you sure you want to schedule this Free
                                  Class? Note, the note will be visible to the
                                  Lead.
                                </span>
                                <table>
                                  <tbody>
                                    <tr>
                                      <td>Free Class Date:</td>
                                      <td>
                                        {moment(
                                          this.state.contactDate,
                                          'YYYY-MM-DD HH:mm',
                                        ).format('lll')}
                                      </td>
                                    </tr>
                                    <tr>
                                      <td>Note:</td>
                                      <td>{this.state.note}</td>
                                    </tr>
                                  </tbody>
                                </table>
                              </span>,
                            )
                          ) {
                            this.saveNote();
                          }
                        } else if (this.state.contactMethod === 'meeting') {
                          if (
                            await confirm(
                              <span>
                                <span>
                                  Are you sure you want to schedule this
                                  Meeting? Note, the note will be visible to the
                                  Lead.
                                </span>
                                <table>
                                  <tbody>
                                    <tr>
                                      <td>Meeting Date:</td>
                                      <td>
                                        {moment(
                                          this.state.contactDate,
                                          'YYYY-MM-DD HH:mm',
                                        ).format('lll')}
                                      </td>
                                    </tr>
                                    <tr>
                                      <td>Note:</td>
                                      <td>{this.state.note}</td>
                                    </tr>
                                  </tbody>
                                </table>
                              </span>,
                            )
                          ) {
                            this.saveNote();
                          }
                        } else {
                          this.saveNote();
                        }
                      }}
                    >
                      Save Notes
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="row">
          <div className="col-md-12 text-center notesTable">
            <ReactTable
              data={this.state.data}
              columns={this.state.columns}
              defaultPageSize={this.state.data.length}
              pageSize={this.state.data.length}
              showPagination={false}
              SubComponent={row => {
                return (
                  <div
                    style={{ padding: '20px', textAlign: 'left' }}
                    dangerouslySetInnerHTML={{ __html: row.original.note }}
                  />
                );
              }}
            />
          </div>
        </div>
        <div>
          <Requests
            requestContent={this.props.leadItem.requestContent}
            space={this.props.space}
            profile={this.props.profile}
          />
        </div>
        <div>
          <LeadEmails
            leadItem={this.props.leadItem}
            fetchCampaign={this.props.fetchCampaign}
            campaignItem={this.props.campaignItem}
            campaignLoading={this.props.campaignLoading}
            space={this.props.space}
            profile={this.props.profile}
          />
        </div>
        <div>
          <EmailsReceived
            submission={this.props.leadItem}
            space={this.props.space}
            profile={this.props.profile}
          />
        </div>
        <div>
          <LeadSMS
            leadItem={this.props.leadItem}
            space={this.props.space}
            profile={this.props.profile}
          />
        </div>
        <div>
          <LeadOrders
            leadItem={this.props.leadItem}
            space={this.props.space}
            profile={this.props.profile}
            snippets={this.props.snippets}
            refundPOSPayment={this.props.refundPOSPayment}
            refundPOSTransactionInProgress={
              this.props.refundPOSTransactionInProgress
            }
            refundPOSTransactionID={this.props.refundPOSTransactionID}
          />
        </div>
        {this.props.showWaiverModal && (
          <div
            className="modal"
            style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)' }}
            onClick={() => this.props.setShowWaiverModal(false)}
          >
            <div
              className="modal-dialog"
              role="document"
              onClick={e => e.stopPropagation()}
            >
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Waiver</h5>
                  <button
                    type="button"
                    className="close"
                    onClick={() => this.props.setShowWaiverModal(false)}
                  >
                    <span>&times;</span>
                  </button>
                </div>
                <div className="modal-body">
                  {getAttributeValue(
                    this.props.space,
                    'School Country Code',
                  ) === 'US' ||
                  getAttributeValue(this.props.space, 'School Country Code') ===
                    'CAD' ? (
                    <ul>
                      <li>
                        <a
                          href={`/#/kapps/services/categories/registrations/mens-registration?id=${
                            this.props.leadItem.id
                          }`}
                        >
                          Adults Waiver
                        </a>
                      </li>
                      <li>
                        <a
                          href={`/#/kapps/services/categories/registrations/kids-registration?id=${
                            this.props.leadItem.id
                          }`}
                        >
                          Kids Waiver
                        </a>
                      </li>
                    </ul>
                  ) : (
                    <ul>
                      <li>
                        <a
                          href={`/#/kapps/services/categories/registrations/mens-registration?id=${
                            this.props.leadItem.id
                          }`}
                        >
                          Mens Waiver
                        </a>
                      </li>
                      <li>
                        <a
                          href={`/#/kapps/services/categories/registrations/pink-team-registration?id=${
                            this.props.leadItem.id
                          }`}
                        >
                          Pink Team Waiver
                        </a>
                      </li>
                      <li>
                        <a
                          href={`/#/kapps/services/categories/registrations/kids-registration?id=${
                            this.props.leadItem.id
                          }`}
                        >
                          Kids Waiver
                        </a>
                      </li>
                    </ul>
                  )}
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => this.props.setShowWaiverModal(false)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {this.state.showFollowUpModal && (
          <div
            className="modal"
            style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)' }}
          >
            <div className="modal-dialog" role="document">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">
                    Set Follow-Up Reminder for{' '}
                    {this.props.leadItem.values['First Name']}{' '}
                    {this.props.leadItem.values['Last Name']}
                  </h5>
                  <button
                    type="button"
                    className="close"
                    onClick={() => this.setState({ showFollowUpModal: false })}
                  >
                    <span>&times;</span>
                  </button>
                </div>
                <div className="modal-body">
                  <div className="form-group">
                    <label>Remind me</label>
                    <select
                      className="form-control"
                      value={this.state.followUpReminderDateString}
                      onChange={e =>
                        this.setState({
                          followUpReminderDateString: e.target.value,
                          followUpReminderDate:
                            e.target.value !== 'Custom'
                              ? getReminderDate(e.target.value)
                              : this.state.followUpReminderDate,
                        })
                      }
                    >
                      <option value="Tomorrow">Tomorrow</option>
                      <option value="2 days from now">2 days from now</option>
                      <option value="Next Week">Next Week</option>
                      <option value="Next Month">Next Month</option>
                      <option value="Custom">Custom date</option>
                      <option value="Never">Never</option>
                    </select>
                  </div>
                  {this.state.followUpReminderDateString === 'Custom' && (
                    <div className="form-group">
                      <label>Date</label>
                      <DayPickerInput
                        placeholder={moment(new Date())
                          .locale(
                            getLocalePreference(
                              this.props.space,
                              this.props.profile,
                            ),
                          )
                          .localeData()
                          .longDateFormat('L')
                          .toLowerCase()}
                        formatDate={formatDate}
                        parseDate={parseDate}
                        onDayChange={day => {
                          if (day) {
                            this.setState({
                              followUpReminderDate:
                                moment(day)
                                  .hour(12)
                                  .format('YYYY-MM-DDTHH:mm:ss') + 'Z',
                            });
                          }
                        }}
                        dayPickerProps={{
                          locale: getLocalePreference(
                            this.props.space,
                            this.props.profile,
                          ),
                          localeUtils: MomentLocaleUtils,
                        }}
                      />
                    </div>
                  )}
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => this.setState({ showFollowUpModal: false })}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      const reminderDate =
                        this.state.followUpReminderDateString === 'Never'
                          ? ''
                          : moment(new Date(this.state.followUpReminderDate))
                              .utc()
                              .format(gmt_format) + 'Z';
                      const leadItem = {
                        ...this.props.leadItem,
                        values: {
                          ...this.props.leadItem.values,
                          'Reminder Date': reminderDate,
                        },
                      };
                      this.props.updateLead({
                        id: this.props.leadItem.id,
                        leadItem,
                        allLeads: this.props.allLeads,
                        showLead: true,
                      });
                      this.setState({ showFollowUpModal: false, leadItem });
                    }}
                  >
                    Set Reminder
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
}

export const LeadDetailView = ({
  profile,
  leadItem,
  allLeads,
  leadsByDate,
  updateLead,
  deleteLead,
  saveLeadNote,
  saveRemoveLeadNote,
  saveCancelTrialNote,
  saveCancelMeetingNote,
  saveStatus,
  fetchCampaign,
  campaignItem,
  campaignLoading,
  currentLeadLoading,
  setShowCallScriptModal,
  showCallScriptModal,
  setShowWaiverModal,
  showWaiverModal,
  setShowSMSModal,
  setShowSetStatusModal,
  showSMSModal,
  showSetStatusModal,
  showMergeLeadsModal,
  setShowMergeLeadsModal,
  showNewReplyModal,
  setShowNewReplyModal,
  updateIsNewReplyReceived,
  isSmsEnabled,
  leadStatusValues,
  updateAttentionRequired,
  space,
  snippets,
  journeyTriggers,
  createJourneyEvent,
  createTrialBooking,
  deleteTrialBooking,
  refundPOSPayment,
  refundPOSTransactionInProgress,
  refundPOSTransactionID,
  addNotification,
  fetchLeads,
}) =>
  currentLeadLoading || !leadItem || !leadItem.values ? (
    <div />
  ) : (
    <LeadDetail
      profile={profile}
      leadItem={leadItem}
      allLeads={allLeads}
      leadsByDate={leadsByDate}
      updateLead={updateLead}
      deleteLead={deleteLead}
      fetchLeads={fetchLeads}
      saveLeadNote={saveLeadNote}
      saveRemoveLeadNote={saveRemoveLeadNote}
      saveCancelTrialNote={saveCancelTrialNote}
      saveCancelMeetingNote={saveCancelMeetingNote}
      saveStatus={saveStatus}
      fetchCampaign={fetchCampaign}
      campaignItem={campaignItem}
      campaignLoading={campaignLoading}
      setShowCallScriptModal={setShowCallScriptModal}
      showCallScriptModal={showCallScriptModal}
      setShowWaiverModal={setShowWaiverModal}
      showWaiverModal={showWaiverModal}
      setShowSMSModal={setShowSMSModal}
      showSMSModal={showSMSModal}
      setShowSetStatusModal={setShowSetStatusModal}
      showSetStatusModal={showSetStatusModal}
      showMergeLeadsModal={showMergeLeadsModal}
      setShowMergeLeadsModal={setShowMergeLeadsModal}
      showNewReplyModal={showNewReplyModal}
      setShowNewReplyModal={setShowNewReplyModal}
      updateIsNewReplyReceived={updateIsNewReplyReceived}
      isSmsEnabled={isSmsEnabled}
      leadStatusValues={leadStatusValues}
      space={space}
      snippets={snippets}
      journeyTriggers={journeyTriggers}
      createJourneyEvent={createJourneyEvent}
      createTrialBooking={createTrialBooking}
      deleteTrialBooking={deleteTrialBooking}
      updateAttentionRequired={updateAttentionRequired}
      refundPOSPayment={refundPOSPayment}
      refundPOSTransactionInProgress={refundPOSTransactionInProgress}
      refundPOSTransactionID={refundPOSTransactionID}
      addNotification={addNotification}
    />
  );

export const LeadDetailContainer = compose(
  connect(
    mapStateToProps,
    mapDispatchToProps,
  ),
  withProps(() => {
    return {};
  }),
  withState('isDirty', 'setIsDirty', false),
  withState('showCallScriptModal', 'setShowCallScriptModal', false),
  withState('showWaiverModal', 'setShowWaiverModal', false),
  withState('showSMSModal', 'setShowSMSModal', false),
  withState('showSetStatusModal', 'setShowSetStatusModal', false),
  withState('showMergeLeadsModal', 'setShowMergeLeadsModal', false),
  withState('showNewReplyModal', 'setShowNewReplyModal', false),
  withHandlers({
    saveCancelTrialNote: ({
      profile,
      leadItem,
      allLeads,
      updateLead,
      fetchLead,
      journeyTriggers,
      createJourneyEvent,
      deleteTrialBooking,
      addNotification,
      setSystemError,
      space,
      setIsDirty,
    }) => (newHistory, contactType, contactDate, note) => {
      leadItem.values['History'] = newHistory;

      let calendarDeleteEvent = null;

      calendarDeleteEvent = {
        summary:
          leadItem.values['First Name'] +
          ' ' +
          leadItem.values['Last Name'] +
          ' - ' +
          convertContactType(contactType) +
          (note.includes('[') && note.includes(']')
            ? ' ' + note.substring(note.indexOf('['), note.indexOf(']') + 1)
            : ''),
        attendeeEmail: leadItem.values['Email'],
        timeZone: getTimezone(profile.timezone, space.defaultTimezone),
        calendarName: getAttributeValue(space, 'Trial Calendar Name'),
      };

      const gymTz1 = getTimezone(profile.timezone, space.defaultTimezone);
      const cdFormats1 = [
        'YYYY-MM-DD HH:mm',
        'YYYYMMDDTHH:mm:ssZ',
        'YYYY-MM-DDTHH:mm:ssZ',
      ];
      let startDateTime = moment.tz(contactDate, cdFormats1, gymTz1);
      let rfcStartDateTime = startDateTime.utc().format('YYYY-MM-DDTHH:mm:ssZ');

      var triggerIdx = journeyTriggers.findIndex(
        element =>
          element['values']['Record Type'] === 'Lead' &&
          element['values']['Lead Condition'] === 'Trial Class Cancelled' &&
          element['values']['Lead Condition Duration'] === '0',
      );
      if (triggerIdx !== -1) {
        console.log('Creating Journey Event');
        var trigger = journeyTriggers.get(triggerIdx);
        var values = {};
        values['Status'] = 'New';
        values['Trigger ID'] = trigger['id'];
        values['Record Type'] = trigger['values']['Record Type'];
        values['Trigger Date'] = moment().format('YYYY-MM-DD');
        values['Event Source Date'] = startDateTime.format('YYYY-MM-DD');
        values['Record ID'] = leadItem['id'];
        values['Record Name'] =
          leadItem['values']['First Name'] +
          ' ' +
          leadItem['values']['Last Name'];
        values['Action'] = trigger['values']['Action'];
        values['Contact Type'] = trigger['values']['Contact Type'];
        values['Template Name'] = trigger['values']['Template Name'];

        createJourneyEvent({ values });
      }

      if (true) {
        values = {};
        values['Lead ID'] = leadItem['id'];
        values['Trial Datetime'] = startDateTime
          .utc()
          .format('YYYYMMDDTHH:mm:ssZ');

        deleteTrialBooking({ values });
      }

      calendarDeleteEvent.startDateTime = rfcStartDateTime;

      updateLead({
        id: leadItem['id'],
        leadItem: leadItem,
        allLeads: allLeads,
        myThis: this,
        addNotification,
        setSystemError,
        calendarDeleteEvent,
      });
      setIsDirty(false);
    },
    saveCancelMeetingNote: ({
      profile,
      leadItem,
      allLeads,
      updateLead,
      journeyTriggers,
      createJourneyEvent,
      addNotification,
      setSystemError,
      space,
      setIsDirty,
    }) => (newHistory, contactType, contactDate, note) => {
      leadItem.values['History'] = newHistory;

      let calendarDeleteEvent = null;

      calendarDeleteEvent = {
        summary:
          leadItem.values['First Name'] +
          ' ' +
          leadItem.values['Last Name'] +
          ' - ' +
          convertContactType(contactType) +
          (note.includes('[') && note.includes(']')
            ? ' ' + note.substring(note.indexOf('['), note.indexOf(']') + 1)
            : ''),
        attendeeEmail: leadItem.values['Email'],
        timeZone: getTimezone(profile.timezone, space.defaultTimezone),
        calendarName: getAttributeValue(space, 'Trial Calendar Name'),
      };

      const gymTz2 = getTimezone(profile.timezone, space.defaultTimezone);
      const cdFormats2 = [
        'YYYY-MM-DD HH:mm',
        'YYYYMMDDTHH:mm:ssZ',
        'YYYY-MM-DDTHH:mm:ssZ',
      ];
      let startDateTime = moment.tz(contactDate, cdFormats2, gymTz2);
      let rfcStartDateTime = startDateTime.utc().format('YYYY-MM-DDTHH:mm:ssZ');

      calendarDeleteEvent.startDateTime = rfcStartDateTime;

      updateLead({
        id: leadItem['id'],
        leadItem: leadItem,
        allLeads: allLeads,
        myThis: this,
        addNotification,
        setSystemError,
        calendarDeleteEvent,
      });
      setIsDirty(false);
    },
    saveRemoveLeadNote: ({
      profile,
      leadItem,
      allLeads,
      updateLead,
      fetchLead,
      addNotification,
      setSystemError,
      space,
      setIsDirty,
    }) => newHistory => {
      leadItem.values['History'] = newHistory;

      updateLead({
        id: leadItem['id'],
        leadItem: leadItem,
        allLeads: allLeads,
        //        fetchLead: fetchLead,
        myThis: this,
        addNotification,
        setSystemError,
      });
      setIsDirty(false);
    },
    refundPOSPayment: ({
      leadItem,
      refundCashTransaction,
      refundPOSTransaction,
      refundPOSTransactionComplete,
      updatePOSOrder,
      incrementPOSStock,
      deletePOSPurchasedItem,
      addNotification,
      setSystemError,
      setIsDirty,
    }) => (
      billingThis,
      orderid,
      paymentId,
      paymentAmount,
      billingChangeReason,
    ) => {
      console.log('### paymentId = ' + paymentId);
      let args = {};
      args.orderid = orderid;
      args.transactionId = paymentId;
      args.refundAmount = paymentAmount;
      args.memberItem = leadItem;
      args.myThis = leadItem.myThis;
      args.billingChangeReason = billingChangeReason;
      args.addNotification = addNotification;
      args.setSystemError = setSystemError;
      args.billingThis = billingThis;
      args.updatePOSOrder = updatePOSOrder;
      args.incrementPOSStock = incrementPOSStock;
      args.deletePOSPurchasedItem = deletePOSPurchasedItem;
      args.refundPOSTransactionComplete = refundPOSTransactionComplete;

      if (paymentId.indexOf('cash') === 0) {
        refundCashTransaction(args);
      } else {
        refundPOSTransaction(args);
      }
    },
    saveLeadNote: ({
      profile,
      leadItem,
      allLeads,
      updateLead,
      fetchLead,
      addNotification,
      setSystemError,
      space,
      journeyTriggers,
      createJourneyEvent,
      setIsDirty,
    }) => async newHistory => {
      const { submission: freshSubmission } = await fetchSubmission({
        id: leadItem.id,
        include: 'values[History]',
      }).catch(() => ({ submission: null }));

      const history = getJson(
        freshSubmission
          ? freshSubmission.values['History']
          : leadItem.values['History'],
      );
      history.push(newHistory);
      leadItem.values['History'] = history;
      if (
        moment(newHistory.contactDate, contact_date_format).isAfter(
          moment(leadItem.values['Last Contact'], contact_date_format),
        )
      ) {
        leadItem.values['Last Contact'] = newHistory.contactDate;
      }
      let calendarEvent = null;

      if (
        newHistory.contactMethod === 'intro_class' ||
        newHistory.contactMethod === 'free_class' ||
        newHistory.contactMethod === 'meeting'
      ) {
        calendarEvent = {
          summary:
            leadItem.values['First Name'] +
            ' ' +
            leadItem.values['Last Name'] +
            ' - ' +
            convertContactType(newHistory.contactMethod),
          description: newHistory['note'],
          location:
            newHistory.contactMethod === 'meeting'
              ? formatPhone(
                  leadItem.values['Phone Number'],
                  getAttributeValue(space, 'PhoneNumber Format'),
                )
              : getAttributeValue(space, 'School Address'),
          attendeeEmail: leadItem.values['Email'],
          timeZone: getTimezone(profile.timezone, space.defaultTimezone),
          calendarName: getAttributeValue(space, 'Trial Calendar Name'),
        };

        const gymTz = getTimezone(profile.timezone, space.defaultTimezone);
        let startDateTime = moment.tz(
          newHistory.contactDate,
          'YYYY-MM-DD HH:mm',
          gymTz,
        );
        let hours = 1;
        if (newHistory.contactMethod === 'meeting') hours = 0.5;
        let endDateTime = startDateTime.clone().add(hours, 'hours');
        let rfcStartDateTime = startDateTime
          .utc()
          .format('YYYY-MM-DDTHH:mm:ssZ');
        let rfcEndDateTime = endDateTime.utc().format('YYYY-MM-DDTHH:mm:ssZ');
        calendarEvent.startDateTime = rfcStartDateTime;
        calendarEvent.endDateTime = rfcEndDateTime;

        if (newHistory.contactMethod === 'intro_class') {
          var triggers = journeyTriggers.filter(
            trigger =>
              trigger['values']['Record Type'] === 'Lead' &&
              trigger['values']['Lead Condition'] === 'Intro Class Scheduled' &&
              trigger['values']['Lead Condition Duration'] === '0',
          );
          triggers.forEach(trigger => {
            console.log('Creating Journey Event');
            var values = {};
            values['Status'] = 'New';
            values['Trigger ID'] = trigger['id'];
            values['Record Type'] = trigger['values']['Record Type'];
            values['Trigger Date'] = moment().format('YYYY-MM-DD');
            values['Event Source Date'] = startDateTime.format('YYYY-MM-DD');
            values['Record ID'] = leadItem['id'];
            values['Record Name'] =
              leadItem['values']['First Name'] +
              ' ' +
              leadItem['values']['Last Name'];
            values['Action'] = trigger['values']['Action'];
            values['Contact Type'] = trigger['values']['Contact Type'];
            values['Template Name'] = trigger['values']['Template Name'];

            createJourneyEvent({ values });
          });
        }
        if (newHistory.contactMethod === 'meeting') {
          var triggers = journeyTriggers.filter(
            trigger =>
              trigger['values']['Record Type'] === 'Lead' &&
              trigger['values']['Lead Condition'] === 'Meeting Scheduled' &&
              trigger['values']['Lead Condition Duration'] === '0',
          );
          triggers.forEach(trigger => {
            console.log('Creating Journey Event');
            var values = {};
            values['Status'] = 'New';
            values['Trigger ID'] = trigger['id'];
            values['Record Type'] = trigger['values']['Record Type'];
            values['Trigger Date'] = moment().format('YYYY-MM-DD');
            values['Event Source Date'] = startDateTime.format('YYYY-MM-DD');
            values['Record ID'] = leadItem['id'];
            values['Record Name'] =
              leadItem['values']['First Name'] +
              ' ' +
              leadItem['values']['Last Name'];
            values['Action'] = trigger['values']['Action'];
            values['Contact Type'] = trigger['values']['Contact Type'];
            values['Template Name'] = trigger['values']['Template Name'];

            createJourneyEvent({ values });
          });
        }
      }
      if (newHistory.contactMethod === 'attended_class') {
        var triggers = journeyTriggers.filter(
          trigger =>
            trigger['values']['Record Type'] === 'Lead' &&
            trigger['values']['Lead Condition'] === 'Intro Attended' &&
            trigger['values']['Lead Condition Duration'] === '0',
        );
        triggers.forEach(trigger => {
          console.log('Creating Journey Event');
          var values = {};
          values['Status'] = 'New';
          values['Trigger ID'] = trigger['id'];
          values['Record Type'] = trigger['values']['Record Type'];
          values['Record ID'] = leadItem['id'];
          values['Record Name'] =
            leadItem['values']['First Name'] +
            ' ' +
            leadItem['values']['Last Name'];
          values['Trigger Date'] = moment().format('YYYY-MM-DD');
          values['Event Source Date'] = moment().format('YYYY-MM-DD');
          values['Action'] = trigger['values']['Action'];
          values['Contact Type'] = trigger['values']['Contact Type'];
          values['Template Name'] = trigger['values']['Template Name'];

          createJourneyEvent({ values });
        });
      }
      if (newHistory.contactMethod === 'noshow_class') {
        var triggers = journeyTriggers.filter(
          trigger =>
            trigger['values']['Record Type'] === 'Lead' &&
            trigger['values']['Lead Condition'] === 'Intro No Show' &&
            trigger['values']['Lead Condition Duration'] === '0',
        );
        triggers.forEach(trigger => {
          console.log('Creating Journey Event');
          var values = {};
          values['Status'] = 'New';
          values['Trigger ID'] = trigger['id'];
          values['Record Type'] = trigger['values']['Record Type'];
          values['Record ID'] = leadItem['id'];
          values['Record Name'] =
            leadItem['values']['First Name'] +
            ' ' +
            leadItem['values']['Last Name'];
          values['Trigger Date'] = moment().format('YYYY-MM-DD');
          values['Event Source Date'] = moment().format('YYYY-MM-DD');
          values['Action'] = trigger['values']['Action'];
          values['Contact Type'] = trigger['values']['Contact Type'];
          values['Template Name'] = trigger['values']['Template Name'];

          createJourneyEvent({ values });
        });
      }
      /* Leave for now, need to allow selection of Trial Classes
      if (newHistory.contactMethod === 'intro_class') {
        console.log('Creating Trial Booking');
        var values = {};
        values['Lead ID'] = leadItem['id'];
        values['Name'] =
          leadItem['values']['First Name'] +
          ' ' +
          leadItem['values']['Last Name'];
        values['Email'] = leadItem['values']['Email'];
        values['Phone Number'] = leadItem['values']['Phone Number'];
        values['Trial Datetime'] = leadItem['values']['Phone Number'];
        values['Class Title'] = leadItem['values']['Phone Number'];

        createJourneyEvent({ values });
      }
*/
      updateLead({
        id: leadItem['id'],
        leadItem: leadItem,
        allLeads: allLeads,
        //  fetchLead: fetchLead,
        myThis: this,
        addNotification,
        setSystemError,
        calendarEvent,
      });
      setIsDirty(false);
    },
    updateIsNewReplyReceived: ({
      leadItem,
      allLeads,
      updateLead,
      fetchLeads,
      addNotification,
      setSystemError,
    }) => () => {
      leadItem.values['Is New Reply Received'] = 'false';
      updateLead({
        id: leadItem.id,
        leadItem,
        allLeads,
        //fetchLeads,
        addNotification,
        setSystemError,
      });
    },
    updateAttentionRequired: ({
      leadItem,
      allLeads,
      updateLead,
      fetchLeads,
      addNotification,
      setSystemError,
    }) => () => {
      leadItem.values['Is New Reply Received'] = 'true';
      updateLead({
        id: leadItem.id,
        leadItem,
        allLeads,
        //fetchLeads,
        addNotification,
        setSystemError,
      });
    },
    saveStatus: ({ leadItem, allLeads, updateLead }) => () => {
      updateLead({
        id: leadItem.id,
        leadItem,
        allLeads,
      });
    },
  }),
  lifecycle({
    UNSAFE_componentWillMount() {
      this.props.fetchLead({
        id: this.props.match.params['id'],
        myThis: this,
        history: this.props.history,
      });
    },
    UNSAFE_componentWillReceiveProps(nextProps) {
      if (this.props.pathname !== nextProps.pathname) {
        this.props.fetchLead({
          id: nextProps.match.params['id'],
          myThis: this,
          history: nextProps.history,
        });
      }

      if (
        nextProps.leadItem.values &&
        nextProps.leadItem['id'] !== this.props.leadItem['id'] &&
        nextProps.leadItem.values['Is New Reply Received'] === 'true' &&
        !this.props.showNewReplyModal
      ) {
        if (getLatestIncomingAction(nextProps.leadItem) !== undefined) {
          this.props.setShowNewReplyModal(true);
        } else {
          this.props.updateIsNewReplyReceived();
        }
      }
    },
    componentDidMount() {
      this.props.setSidebarDisplayType('leads');
      $('.content')
        .parent('div')[0]
        .scrollIntoView(true);

      if (this.props.allLeads.length === 0) {
        this.props.fetchLeads();
      }
    },
    componentWillUnmount() {},
  }),
)(LeadDetailView);

class LeadEmails extends Component {
  constructor(props) {
    super(props);
    const data = this.getData(this.props.leadItem);
    this._columns = this.getColumns();
    this.getCampaign = this.getCampaign.bind(this);
    this.substituteFields = this.substituteFields.bind(this);
    this.state = {
      data,
    };
  }

  UNSAFE_componentWillReceiveProps(nextProps) {
    if (nextProps.leadItem) {
      this.setState({
        data: this.getData(nextProps.leadItem),
      });
    }
  }

  UNSAFE_componentWillMount() {
    this.props.fetchCampaign({ setDummy: true });
  }

  getColumns() {
    return [
      {
        accessor: 'Subject',
        Header: 'Subject',
        width: 600,
        style: { whiteSpace: 'unset' },
      },
      { accessor: 'Sent Date Formatted', Header: 'Sent Date' },
      {
        id: 'error',
        Header: '',
        width: 40,
        Cell: ({ original, index }) =>
          original['error'] && original['errorDate'] ? (
            <span
              data-tip={`${original['error']} — ${original['errorDate']}`}
              data-for={`leadEmail-error-${index}`}
              style={{
                display: 'flex',
                justifyContent: 'center',
                cursor: 'help',
                color: '#c0392b',
                fontSize: '18px',
                lineHeight: 1,
              }}
            >
              ⚠
              <ReactTooltip
                id={`leadEmail-error-${index}`}
                place="left"
                effect="solid"
                type="error"
              />
            </span>
          ) : null,
      },
    ];
  }

  getData(leadItem) {
    let emails = leadItem.emailsSent;
    if (!emails) {
      return [];
    } else if (typeof emails !== 'object') {
      emails = JSON.parse(emails);
    }

    emails = emails.sort(function(email1, email2) {
      if (
        moment(email1['Sent Date'], email_date_format).isAfter(
          moment(email2['Sent Date'], email_date_format),
        )
      ) {
        return -1;
      } else if (
        moment(email1['Sent Date'], email_date_format).isBefore(
          moment(email2['Sent Date'], email_date_format),
        )
      ) {
        return 1;
      }
      return 0;
    });

    emails.forEach(email => {
      email['Sent Date Formatted'] = moment(
        email['Sent Date'],
        email_date_format,
      ).format('L HH:mm');
    });
    return emails;
  }

  getCampaign(campaignId) {
    this.props.fetchCampaign({ id: campaignId, history: this.props.history });
  }
  escapeRegExp(str) {
    return str.replace(/([.*+?^=!:${}()|\[\]\/\\])/g, '\\$1');
  }
  substituteFields(body) {
    if (body === undefined) return '';
    body = body.replace(
      /\${submitterName}/g,
      this.props.campaignItem.createdBy,
    );
    body = body.replace(
      /member\('First Name'\)/g,
      this.props.leadItem.values['First Name'],
    );
    body = body.replace(
      /member\('Last Name'\)/g,
      this.props.leadItem.values['Last Name'],
    );
    var matches = body.match(/\$\{.*?\('(.*?)'\)\}/g);
    var self = this;
    if (matches !== null) {
      matches.forEach(function(value, index) {
        console.log(value);
        if (value.indexOf('spaceAttributes') !== -1) {
          body = body.replace(
            new RegExp(self.escapeRegExp(value), 'g'),
            getAttributeValue(self.props.space, value.split("'")[1]),
          );
        }
      });
    }
    return body;
  }
  render() {
    return (
      <div className="row">
        <div className="col-sm-10">
          <span style={{ width: '100%' }}>
            <h3>Emails Sent</h3>
            <ReactTable
              columns={this._columns}
              data={this.state.data}
              defaultPageSize={this.state.data.length}
              pageSize={this.state.data.length}
              showPagination={false}
              width={500}
              expanded={this.state.expandedRows}
              onExpandedChange={(newExpanded, index) => {
                let rows = [];
                if (newExpanded[index]) {
                  rows[index] = true;
                  this.getCampaign(this.state.data[index]['Campaign Id']);
                }
                this.setState({
                  expandedRows: rows,
                });
              }}
              SubComponent={row => {
                return (
                  <div style={{ padding: '20px', textAlign: 'left' }}>
                    <div id={row.original['Campaign Id']}>
                      {this.props.campaignLoading ? (
                        <div>Loading... </div>
                      ) : (
                        <div style={{ border: 'solid 1px rgba(0,0,0,0.05)' }}>
                          <div className="row">
                            <div className="col-sm-2">
                              <label>Viewed:</label>
                            </div>
                            <div className="col-sm-8">
                              {this.props.campaignItem !== undefined &&
                              this.props.campaignItem.values[
                                'Opened By Members'
                              ] !== undefined
                                ? this.props.campaignItem.values[
                                    'Opened By Members'
                                  ].indexOf(this.props.leadItem.id) !== -1
                                  ? 'Yes'
                                  : 'No'
                                : 'No'}
                            </div>
                          </div>
                          <div className="row">
                            <div className="col-sm-2">
                              <label>Subject:</label>
                            </div>
                            <div className="col-sm-8">
                              {this.props.campaignItem.values['Subject']}
                            </div>
                          </div>
                          <div className="row">
                            <div className="col-sm-2">
                              <label>Sent Date:</label>
                            </div>
                            <div className="col-sm-8">
                              {this.props.campaignItem.values['Sent Date']}
                            </div>
                          </div>
                          <div className="row">
                            <div className="col-sm-2">
                              <label>Content:</label>
                            </div>
                          </div>
                          <div
                            className="row"
                            style={{ marginLeft: '20px', marginRight: '0' }}
                          >
                            <div
                              className="emailBodyView"
                              style={{ border: 'solid 1px rgba(0,0,0,0.05)' }}
                            >
                              <span
                                dangerouslySetInnerHTML={{
                                  __html: this.substituteFields(
                                    this.props.campaignItem.values['Body'],
                                  ),
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }}
            />
          </span>
        </div>
      </div>
    );
  }
}
