import React from 'react';
import { connect } from 'react-redux';
import { compose, withState, lifecycle, withHandlers } from 'recompose';
import $ from 'jquery';
import 'bootstrap/scss/bootstrap.scss';
import { StatusMessagesContainer } from '../StatusMessages';
import { actions as reportingActions } from '../../redux/modules/reporting';
import { actions as leadsActions } from '../../redux/modules/leads';
import { actions as servicesActions } from '../../redux/modules/services';
import { actions as posActions } from '../../redux/modules/pos';
import { actions as triggerActions } from '../../../../space/src/redux/modules/journeyTriggers';
import { actions as dataStoreActions } from '../../redux/modules/settingsDatastore';
import 'react-tabulator/lib/styles.css'; // default theme
import 'react-tabulator/css/bootstrap/tabulator_bootstrap.min.css'; // use Theme(s)
import { actions as appActions } from '../../redux/modules/memberApp';
import { actions as campaignActions } from '../../redux/modules/campaigns';
import { MemberActivityReport } from './MemberActivity';
import { MemberFinancialStats } from './MemberFinancialStats';
import { MemberStatistics } from './MemberStatistics';
import { MemberFinancialReportContainer } from './MemberFinancialReport';
import { LeadsActivityReport } from './LeadActivity';
import { PDDailyReport } from './PDDaily';
import { GBOnlineReport } from './GBOnlineReport';
import { Services } from './Services';
import { InactiveCustomersChart } from './PaysmartInactiveCustomers';
import { VariationCustomers } from './PaysmartVariations';
import { MemberBirthdays } from './MemberBirthdays';
import { MemberLastAttendance } from './MemberLastAttendance';
import { MemberMostAttendance } from './MemberMostAttendance';
import { PaysmartMemberDescrepencies } from './PaysmartMemberDescrepencies';
import { StripeMemberDescrepencies } from './StripeMemberDescrepencies';
import { InactiveMembersNoHistory } from './InactiveMembersNoHistory';
import { PaysmartFailedPayments } from './PaysmartFailedPayments';
import { BamboraFailedPayments } from './BamboraFailedPayments';
import { StripeFailedPayments } from './StripeFailedPayments';
import { PaysmartOverdues } from './PaysmartOverdues';
import { StripeBillingTransactions } from './StripeBillingTransactions';
import { StripeMembershipTransactions } from './StripeMembershipTransactions';
import { AdditionalServicesReportContainer } from './AdditionalServicesReport';
import { ResumingMembers } from './ResumingMembers';
import { actions } from '../../redux/modules/members';
import { actions as attendanceActions } from '../../redux/modules/attendance';
import moment from 'moment';
import { Utils, KappNavLink } from 'common';
import { CoreForm } from '@kineticdata/react';
import { getAttributeValue } from '../../lib/react-kinops-components/src/utils';
import { getTimezone } from '../leads/LeadsUtils';

const SET_SIDEBAR_OPEN = Utils.namespace('layout', 'SET_SIDEBAR_OPEN');
const setSidebarOpen = open => ({ type: SET_SIDEBAR_OPEN, payload: open });

const mapStateToProps = state => ({
  sidebarOpen: state.app.layout.sidebarOpen,
  reports: state.member.reporting.activityReport,
  activityReportLoading: state.member.reporting.activityReportLoading,
  members: state.member.members.allMembers,
  memberInitialLoadComplete: state.member.members.memberInitialLoadComplete,
  membersNextPageToken: state.member.members.membersNextPageToken,
  memberLastFetchTime: state.member.members.memberLastFetchTime,
  profile: state.member.app.profile,
  leads: state.member.leads.allLeads,
  leadsByDate: state.member.leads.leadsByDate,
  membersLoading: state.member.members.membersLoading,
  memberNotesLoaded: state.member.members.memberNotesLoaded,
  memberNotesLoading: state.member.members.memberNotesLoading,
  leadsLoading: state.member.leads.leadsLoading,
  leadsByDateLoading: state.member.leads.leadsByDateLoading,
  reportPreferences: state.member.app.reportPreferences,
  memberStatusValues: state.member.app.memberStatusValues,
  paymentPeriods: state.member.app.paymentPeriods,
  leadStatusValues: state.member.app.leadStatusValues,
  leadSourceValues: state.member.app.leadSourceValues,
  triggers: state.member.app.triggers,
  programs: state.member.app.programs,
  additionalPrograms: state.member.app.additionalPrograms,
  belts: state.member.app.belts,
  beltSizes: state.member.app.beltSizes,
  membershipTypes: state.member.app.membershipTypes,
  inactiveCustomersCount: state.member.members.inactiveCustomersCount,
  inactiveCustomersLoading: state.member.members.inactiveCustomersLoading,
  variationCustomers: state.member.members.variationCustomers,
  variationCustomersLoading: state.member.members.variationCustomersLoading,
  customerRefunds: state.member.members.customerRefunds,
  customerRefundsLoading: state.member.members.customerRefundsLoading,
  posOrdersLoading: state.member.pos.posOrdersLoading,
  posOrders: state.member.pos.posOrders,
  FAILEDpaymentHistory: state.member.members.FAILEDpaymentHistory,
  FAILEDpaymentHistoryLoading: state.member.members.FAILEDpaymentHistoryLoading,
  SUCCESSFULpaymentHistory: state.member.members.SUCCESSFULpaymentHistory,
  SUCCESSFULpaymentHistoryLoading:
    state.member.members.SUCCESSFULpaymentHistoryLoading,
  CHARGESpaymentHistory: state.member.members.CHARGESpaymentHistory,
  CHARGESpaymentHistoryLoading:
    state.member.members.CHARGESpaymentHistoryLoading,
  overdues: state.member.members.overdues,
  overduesLoading: state.member.members.overduesLoading,
  space: state.member.app.space,
  billingCustomersLoading: state.member.members.billingCustomersLoading,
  billingCustomers: state.member.members.billingCustomers,
  services: state.member.services.services,
  servicesLoading: state.member.services.servicesLoading,
  fetchingAttendancesByDate: state.member.attendance.fetchingAttendancesByDate,
  attendancesByDate: state.member.attendance.attendancesByDate,
  emailCampaignsByDate: state.member.campaigns.allEmailCampaignsByDate,
  emailCampaignsByDateLoading:
    state.member.campaigns.emailCampaignsByDateLoading,
  journeyTriggers: state.space.journeyTriggers.journeyTriggers,
  journeyInfoLoading: state.space.journeyTriggers.journeyInfoLoading,
  emailTemplates: state.member.datastore.emailTemplates,
  emailTemplatesLoading: state.member.datastore.emailTemplatesLoading,
});

const mapDispatchToProps = {
  setSidebarOpen,
  fetchReport: reportingActions.fetchActivityReport,
  setReport: reportingActions.setActivityReport,
  fetchServicesByDate: servicesActions.fetchServicesByDate,
  fetchMembers: actions.fetchMembers,
  fetchLeads: leadsActions.fetchLeads,
  fetchLeadsByDate: leadsActions.fetchLeadsByDate,
  updateReportPreferences: appActions.updateReportPreferences,
  fetchInactiveCustomersCount: actions.fetchInactiveCustomersCount,
  setInactiveCustomersCount: actions.setInactiveCustomersCount,
  fetchVariationCustomers: actions.fetchVariationCustomers,
  setVariationCustomers: actions.setVariationCustomers,
  fetchCustomerRefunds: actions.fetchCustomerRefunds,
  setCustomerRefunds: actions.setCustomerRefunds,
  fetchPaymentHistory: actions.fetchPaymentHistory,
  setPaymentHistory: actions.setPaymentHistory,
  fetchOverdues: actions.fetchOverdues,
  setOverdues: actions.setOverdues,
  fetchBillingCustomers: actions.fetchBillingCustomers,
  setBillingCustomers: actions.setBillingCustomers,
  setSidebarDisplayType: appActions.setSidebarDisplayType,
  fetchAttendancesByDate: attendanceActions.fetchAttendancesByDate,
  fetchPOSOrders: posActions.fetchPOSOrders,
  fetchEmailCampaignsByDate: campaignActions.fetchEmailCampaignsByDate,
  fetchJourneyInfo: triggerActions.fetchJourneyInfo,
  fetchEmailTemplates: dataStoreActions.fetchEmailTemplates,
};

export const ReportsView = ({
  reports,
  activityReportLoading,
  members,
  leads,
  leadsByDate,
  profile,
  fetchMembers,
  membersLoading,
  memberInitialLoadComplete,
  membersNextPageToken,
  memberLastFetchTime,
  memberNotesLoaded,
  memberNotesLoading,
  fetchServicesByDate,
  services,
  servicesLoading,
  fetchLeads,
  fetchLeadsByDate,
  leadsLoading,
  leadsByDateLoading,
  showMemberActivityReport,
  setShowMemberActivityReport,
  showMemberFinancialStats,
  setShowMemberFinancialStats,
  showMemberStatistics,
  setShowMemberStatistics,
  showMemberFinancialReport,
  setShowMemberFinancialReport,
  showBirthdaysReport,
  setBirthdaysReport,
  showLastAttendance,
  setShowLastAttendance,
  showMostAttendance,
  setShowMostAttendance,
  showLeadActivityReport,
  setShowLeadActivityReport,
  sidebarOpen,
  setSidebarOpen,
  showPDDailyReport,
  setShowPDDailyReport,
  showGBOnlineReport,
  setShowGBOnlineReport,
  showServicesReport,
  setServicesReport,
  showResumingReport,
  setResumingReport,
  updatePreferences,
  showInactiveChart,
  setShowInactiveChart,
  setShowInactiveMembers,
  showInactiveMembers,
  reportPreferences,
  memberStatusValues,
  paymentPeriods,
  leadStatusValues,
  leadSourceValues,
  programs,
  additionalPrograms,
  belts,
  beltSizes,
  membershipTypes,
  inactiveCustomersCount,
  getInactiveCustomersCount,
  inactiveCustomersLoading,
  variationCustomers,
  variationCustomersLoading,
  getVariationCustomers,
  customerRefunds,
  customerRefundsLoading,
  posOrders,
  posOrdersLoading,
  getCustomerRefunds,
  showVariationsReport,
  setShowVariationsReport,
  showDescrepenciesReport,
  setShowDescrepenciesReport,
  FAILEDpaymentHistory,
  FAILEDpaymentHistoryLoading,
  SUCCESSFULpaymentHistory,
  SUCCESSFULpaymentHistoryLoading,
  CHARGESpaymentHistory,
  CHARGESpaymentHistoryLoading,
  overdues,
  overduesLoading,
  showFailedBamboraPaymentsReport,
  setShowFailedBamboraPaymentsReport,
  showFailedPaymentsReport,
  setShowFailedPaymentsReport,
  getFailedPayments,
  getSuccessfulPayments,
  showOverduesReport,
  setShowOverduesReport,
  showStripeBillingTransactions,
  setShowStripeBillingTransactions,
  showStripeMembershipTransactions,
  setShowStripeMembershipTransactions,
  getOverdues,
  showAdditionalServicesReport,
  setShowAdditionalServicesReport,
  fetchPaymentHistory,
  setPaymentHistory,
  fetchOverdues,
  setOverdues,
  space,
  billingCustomersLoading,
  billingCustomers,
  fetchBillingCustomers,
  setBillingCustomers,
  fetchVariationCustomers,
  setVariationCustomers,
  fetchCustomerRefunds,
  setCustomerRefunds,
  triggers,
  onDummyFormLoaded,
  setDummyFormLoaded,
  dummyFormLoaded,
  singleSetDummyFormLoaded,
  fetchAttendancesByDate,
  fetchingAttendancesByDate,
  attendancesByDate,
  fetchPOSOrders,
  fetchEmailCampaignsByDate,
  emailCampaignsByDate,
  emailCampaignsByDateLoading,
  fetchJourneyInfo,
  journeyTriggers,
  journeyInfoLoading,
  emailTemplatesLoading,
  emailTemplates,
  fetchEmailTemplates,
}) => (
  <div className="reports">
    {memberInitialLoadComplete && (
      <div>
        <StatusMessagesContainer />
        <div style={{ margin: '10px' }}>
          <div className="row">
            <button
              type="button"
              className="btn btn-primary report-btn-default"
              disabled={!dummyFormLoaded}
              onClick={e => {
                const opening = !showMemberActivityReport;
                setShowMemberActivityReport(opening);
                // These are full-width, full-height grids, so opening one
                // retracts the member sidebar to give it the room. Only when
                // the sidebar is open, and never on close: a sidebar the user
                // deliberately reopened is left alone.
                if (opening && sidebarOpen) {
                  setSidebarOpen(false);
                }
              }}
            >
              {showMemberActivityReport
                ? 'Hide Member Activity Report'
                : 'Show Member Activity Report'}
            </button>
          </div>
          {!showMemberActivityReport ? null : (
            <div className="row">
              <MemberActivityReport
                reports={reports}
                members={members}
                reportPreferences={reportPreferences}
                updatePreferences={updatePreferences}
                memberStatusValues={memberStatusValues}
                paymentPeriods={paymentPeriods}
                programs={programs}
                additionalPrograms={additionalPrograms}
                belts={belts}
                beltSizes={beltSizes}
                membershipTypes={membershipTypes}
                space={space}
                triggers={triggers}
                profile={profile}
                fetchMembers={fetchMembers}
                membersNextPageToken={membersNextPageToken}
                memberInitialLoadComplete={memberInitialLoadComplete}
                memberLastFetchTime={memberLastFetchTime}
                memberNotesLoaded={memberNotesLoaded}
                memberNotesLoading={memberNotesLoading}
                membersLoading={membersLoading}
              />
            </div>
          )}
        </div>
        {getAttributeValue(space, 'Franchisor') !== 'YES' && (
          <div style={{ margin: '20px 0px 0px 10px' }} id="birthdays-report">
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setBirthdaysReport(showBirthdaysReport ? false : true);
                }}
              >
                {showBirthdaysReport
                  ? 'Hide Birthdays Due'
                  : 'Show Birthdays Due'}
              </button>
            </div>
            {!showBirthdaysReport ? null : (
              <div className="row">
                <div className="birthdaysReport">
                  <MemberBirthdays allMembers={members} />
                </div>
              </div>
            )}
          </div>
        )}
        {getAttributeValue(space, 'Franchisor') !== 'YES' && (
          <div style={{ margin: '20px 0px 0px 10px' }} id="attendance-report">
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowLastAttendance(showLastAttendance ? false : true);
                }}
              >
                {showLastAttendance
                  ? 'Hide Last Attendance'
                  : 'Show Last Attendance'}
              </button>
            </div>
            {!showLastAttendance ? null : (
              <div className="row">
                <div className="attendanceReport">
                  <MemberLastAttendance allMembers={members} />
                </div>
              </div>
            )}
          </div>
        )}
        {getAttributeValue(space, 'Franchisor') !== 'YES' && (
          <div
            style={{ margin: '20px 0px 0px 10px' }}
            id="most-attendance-report"
          >
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowMostAttendance(showMostAttendance ? false : true);
                }}
              >
                {showMostAttendance
                  ? 'Hide Most Attendance'
                  : 'Show Most Attendance'}
              </button>
            </div>
            {!showMostAttendance ? null : (
              <div className="row">
                <div className="attendanceReport">
                  <MemberMostAttendance
                    allMembers={members}
                    programs={programs}
                    fetchAttendancesByDate={fetchAttendancesByDate}
                    fetchingAttendancesByDate={fetchingAttendancesByDate}
                    attendancesByDate={attendancesByDate}
                    space={space}
                    profile={profile}
                  />
                </div>
              </div>
            )}
          </div>
        )}
        <div style={{ margin: '10px' }}>
          {/* <div className="row">
            <button
              type="button"
              className="btn btn-primary report-btn-default"
              disabled={!dummyFormLoaded}
              onClick={e =>
                setShowMemberFinancialStats(
                  showMemberFinancialStats ? false : true,
                )
              }
            >
              {showMemberFinancialStats
                ? 'Hide Member Financial Statistics'
                : 'Show Member Financial Statistics'}
            </button>
          </div>
          {!showMemberFinancialStats ? null : (
            <div className="row">
              <MemberFinancialStats
                members={members}
                billingCustomersLoading={billingCustomersLoading}
                billingCustomers={billingCustomers}
                fetchBillingCustomers={fetchBillingCustomers}
                setBillingCustomers={setBillingCustomers}
                variationCustomers={variationCustomers}
                variationCustomersLoading={variationCustomersLoading}
                fetchVariationCustomers={fetchVariationCustomers}
                setVariationCustomers={setVariationCustomers}
                customerRefunds={customerRefunds}
                customerRefundsLoading={customerRefundsLoading}
                fetchCustomerRefunds={fetchCustomerRefunds}
                setCustomerRefunds={setCustomerRefunds}
                fetchPaymentHistory={fetchPaymentHistory}
                setPaymentHistory={setPaymentHistory}
                FAILEDpaymentHistory={FAILEDpaymentHistory}
                FAILEDpaymentHistoryLoading={FAILEDpaymentHistoryLoading}
                SUCCESSFULpaymentHistory={SUCCESSFULpaymentHistory}
                SUCCESSFULpaymentHistoryLoading={
                  SUCCESSFULpaymentHistoryLoading
                }
                fetchServicesByDate={fetchServicesByDate}
                services={services}
                servicesLoading={servicesLoading}
                space={space}
                profile={profile}
              />
            </div>
          )} */}
          <div className="row">
            <button
              type="button"
              className="btn btn-primary report-btn-default"
              disabled={!dummyFormLoaded}
              onClick={e =>
                setShowMemberStatistics(showMemberStatistics ? false : true)
              }
            >
              {showMemberStatistics
                ? 'Hide Member Statistics'
                : 'Show Member Statistics'}
            </button>
          </div>
          {!showMemberStatistics ? null : (
            <div className="row">
              <MemberStatistics
                members={members}
                billingCustomersLoading={billingCustomersLoading}
                billingCustomers={billingCustomers}
                fetchBillingCustomers={fetchBillingCustomers}
                setBillingCustomers={setBillingCustomers}
                variationCustomers={variationCustomers}
                variationCustomersLoading={variationCustomersLoading}
                fetchVariationCustomers={fetchVariationCustomers}
                setVariationCustomers={setVariationCustomers}
                customerRefunds={customerRefunds}
                customerRefundsLoading={customerRefundsLoading}
                fetchCustomerRefunds={fetchCustomerRefunds}
                setCustomerRefunds={setCustomerRefunds}
                fetchPaymentHistory={fetchPaymentHistory}
                setPaymentHistory={setPaymentHistory}
                FAILEDpaymentHistory={FAILEDpaymentHistory}
                FAILEDpaymentHistoryLoading={FAILEDpaymentHistoryLoading}
                SUCCESSFULpaymentHistory={SUCCESSFULpaymentHistory}
                SUCCESSFULpaymentHistoryLoading={
                  SUCCESSFULpaymentHistoryLoading
                }
                fetchServicesByDate={fetchServicesByDate}
                services={services}
                servicesLoading={servicesLoading}
                space={space}
                profile={profile}
              />
            </div>
          )}
        </div>
        {!Utils.isMemberOf(profile, 'Billing') ? (
          <div />
        ) : (
          <div style={{ margin: '10px' }}>
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e =>
                  setShowMemberFinancialReport(
                    showMemberFinancialReport ? false : true,
                  )
                }
              >
                {showMemberFinancialReport
                  ? 'Hide Member Financial Report'
                  : 'Show Member Financial Report'}
              </button>
            </div>
            {!showMemberFinancialReport ? null : (
              <div className="row">
                <MemberFinancialReportContainer
                  addNotification
                  setSystemError
                />
              </div>
            )}
          </div>
        )}
        {profile.username !== 'unus@uniqconsulting.com.au' ? (
          <div />
        ) : (
          <div style={{ margin: '10px' }}>
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e =>
                  setShowInactiveMembers(showInactiveMembers ? false : true)
                }
              >
                {showInactiveMembers
                  ? 'Hide Inactive Member with No History'
                  : 'Show Inactive Member with No History'}
              </button>
            </div>
            {!showInactiveMembers ? null : (
              <div className="row">
                <InactiveMembersNoHistory members={members} space={space} />
              </div>
            )}
          </div>
        )}
        <div style={{ margin: '20px 0px 0px 10px' }} id="leads-report">
          <div className="row">
            <button
              type="button"
              className="btn btn-primary report-btn-default"
              disabled={!dummyFormLoaded}
              onClick={e => {
                const opening = !showLeadActivityReport;
                setShowLeadActivityReport(opening);
                // Same reasoning as the member report above.
                if (opening && sidebarOpen) {
                  setSidebarOpen(false);
                }
                document.getElementById('leads-report').scrollIntoView();
              }}
            >
              {showLeadActivityReport
                ? 'Hide Leads Activity Report'
                : 'Show Leads Activity Report'}
            </button>
          </div>
          {!showLeadActivityReport ? null : (
            <div className="row">
              <LeadsActivityReport
                fetchLeads={fetchLeads}
                leads={leads}
                leadsLoading={leadsLoading}
                reportPreferences={reportPreferences}
                updatePreferences={updatePreferences}
                leadStatusValues={leadStatusValues}
                leadSourceValues={leadSourceValues}
                triggers={triggers}
                profile={profile}
                space={space}
              />
            </div>
          )}
        </div>
        {getAttributeValue(space, 'Franchisor') !== 'YES' && (
          <div style={{ margin: '20px 0px 0px 10px' }} id="pddaily-report">
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowPDDailyReport(showPDDailyReport ? false : true);
                  document.getElementById('pddaily-report').scrollIntoView();
                }}
              >
                {showLeadActivityReport
                  ? 'Hide PD Daily Report'
                  : 'Show PD Daily Report'}
              </button>
            </div>
            {!showPDDailyReport ? null : (
              <div className="row">
                <PDDailyReport
                  fetchLeadsByDate={fetchLeadsByDate}
                  leadsByDate={leadsByDate}
                  leadsByDateLoading={leadsByDateLoading}
                  members={members}
                  fetchMembers={fetchMembers}
                  membersNextPageToken={membersNextPageToken}
                  memberInitialLoadComplete={memberInitialLoadComplete}
                  memberLastFetchTime={memberLastFetchTime}
                  memberNotesLoaded={memberNotesLoaded}
                  profile={profile}
                  space={space}
                />
              </div>
            )}
          </div>
        )}
        {getAttributeValue(space, 'GB Online Affiliate') === 'YES' && (
          <div style={{ margin: '20px 0px 0px 10px' }} id="gbonline-report">
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowGBOnlineReport(showGBOnlineReport ? false : true);
                  document.getElementById('gbonline-report').scrollIntoView();
                }}
              >
                {showGBOnlineReport
                  ? 'Hide GB Online Report'
                  : 'Show GB Online Report'}
              </button>
            </div>
            {!showGBOnlineReport ? null : (
              <div className="row">
                <GBOnlineReport
                  fetchEmailCampaignsByDate={fetchEmailCampaignsByDate}
                  emailCampaignsByDate={emailCampaignsByDate}
                  emailCampaignsByDateLoading={emailCampaignsByDateLoading}
                  fetchJourneyInfo={fetchJourneyInfo}
                  journeyTriggers={journeyTriggers}
                  journeyInfoLoading={journeyInfoLoading}
                  emailTemplatesLoading={emailTemplatesLoading}
                  emailTemplates={emailTemplates}
                  fetchEmailTemplates={fetchEmailTemplates}
                  profile={profile}
                  space={space}
                />
              </div>
            )}
          </div>
        )}
        <div style={{ margin: '20px 0px 0px 10px' }} id="services-report">
          <div className="row">
            <button
              type="button"
              className="btn btn-primary report-btn-default"
              disabled={!dummyFormLoaded}
              onClick={e => {
                setServicesReport(showServicesReport ? false : true);
                document.getElementById('services-report').scrollIntoView();
              }}
            >
              {showServicesReport
                ? 'Hide Services Report'
                : 'Show Services Report'}
            </button>
          </div>
          {!showServicesReport ? null : (
            <div className="row">
              <Services
                fetchServicesByDate={fetchServicesByDate}
                services={services}
                servicesLoading={servicesLoading}
                profile={profile}
                space={space}
              />
            </div>
          )}
        </div>
        {getAttributeValue(space, 'Franchisor') !== 'YES' && (
          <div style={{ margin: '20px 0px 0px 10px' }} id="resuming-report">
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setResumingReport(showResumingReport ? false : true);
                  document.getElementById('resuming-report').scrollIntoView();
                }}
              >
                {showResumingReport
                  ? 'Hide Resuming Members Report'
                  : 'Show Resuming Members Report'}
              </button>
            </div>
            {!showResumingReport ? null : (
              <div className="row">
                <ResumingMembers allMembers={members} />
              </div>
            )}
          </div>
        )}
        {Utils.getAttributeValue(space, 'Billing Company') !== 'PaySmart' ||
        !Utils.isMemberOf(profile, 'Role::Program Managers') ? (
          <div />
        ) : (
          <div style={{ margin: '20px 0px 0px 10px' }} id="inactive-report">
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowInactiveChart(showInactiveChart ? false : true);
                }}
              >
                {showInactiveChart
                  ? 'Hide Inactive Chart'
                  : 'Show Inactive Chart'}
              </button>
            </div>
            {!showInactiveChart ? null : (
              <div className="row">
                <div className="inactiveChart">
                  <InactiveCustomersChart
                    inactiveCustomersCount={inactiveCustomersCount}
                    getInactiveCustomersCount={getInactiveCustomersCount}
                    inactiveCustomersLoading={inactiveCustomersLoading}
                    profile={profile}
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {Utils.getAttributeValue(space, 'Billing Company') !== 'PaySmart' ||
        !Utils.isMemberOf(profile, 'Role::Program Managers') ? (
          <div />
        ) : (
          <div style={{ margin: '20px 0px 0px 10px' }} id="variations-report">
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowVariationsReport(showVariationsReport ? false : true);
                  document.getElementById('variations-report').scrollIntoView();
                }}
              >
                {showVariationsReport
                  ? 'Hide Variations Report'
                  : 'Show Variations Report'}
              </button>
            </div>
            {!showVariationsReport ? null : (
              <div className="row">
                <div>
                  <VariationCustomers
                    members={members}
                    getVariationCustomers={getVariationCustomers}
                    variationCustomers={variationCustomers}
                    variationCustomersLoading={variationCustomersLoading}
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {Utils.getAttributeValue(space, 'Billing Company') !== 'PaySmart' ||
        !Utils.isMemberOf(profile, 'Role::Program Managers') ? (
          <div />
        ) : (
          <div
            style={{ margin: '20px 0px 0px 10px' }}
            id="descrepencies-report"
          >
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowDescrepenciesReport(
                    showDescrepenciesReport ? false : true,
                  );
                  document
                    .getElementById('descrepencies-report')
                    .scrollIntoView();
                }}
              >
                {showDescrepenciesReport
                  ? 'Hide PaySmart Descrepencies Report'
                  : 'Show PaySmart Descrepencies Report'}
              </button>
            </div>
            {!showDescrepenciesReport ? null : (
              <div className="row">
                <div>
                  <PaysmartMemberDescrepencies
                    members={members}
                    billingCustomersLoading={billingCustomersLoading}
                    billingCustomers={billingCustomers}
                    fetchBillingCustomers={fetchBillingCustomers}
                    setBillingCustomers={setBillingCustomers}
                    space={space}
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {Utils.getAttributeValue(space, 'Billing Company') !== 'Stripe' ||
        !Utils.isMemberOf(profile, 'Role::Program Managers') ? (
          <div />
        ) : (
          <div
            style={{ margin: '20px 0px 0px 10px' }}
            id="descrepencies-report"
          >
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowDescrepenciesReport(
                    showDescrepenciesReport ? false : true,
                  );
                  document
                    .getElementById('descrepencies-report')
                    .scrollIntoView();
                }}
              >
                {showDescrepenciesReport
                  ? 'Hide Stripe Descrepencies Report'
                  : 'Show Stripe Descrepencies Report'}
              </button>
            </div>
            {!showDescrepenciesReport ? null : (
              <div className="row">
                <div>
                  <StripeMemberDescrepencies
                    members={members}
                    billingCustomersLoading={billingCustomersLoading}
                    billingCustomers={billingCustomers}
                    fetchBillingCustomers={fetchBillingCustomers}
                    setBillingCustomers={setBillingCustomers}
                    space={space}
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {(Utils.getAttributeValue(space, 'Billing Company') !== 'Bambora' &&
          Utils.getAttributeValue(space, 'Bambora Stripe Migration') !==
            'Migrated') ||
        !Utils.isMemberOf(profile, 'Role::Program Managers') ? (
          <div />
        ) : (
          <div style={{ margin: '20px 0px 0px 10px' }} id="failed-report">
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowFailedBamboraPaymentsReport(
                    showFailedBamboraPaymentsReport ? false : true,
                  );
                  document.getElementById('failed-report').scrollIntoView();
                }}
              >
                {showFailedBamboraPaymentsReport
                  ? getAttributeValue(space, 'Bambora Stripe Migration') ===
                    'Migrated'
                    ? 'Hide Failed Bambora Payments Report'
                    : 'Hide Failed Payments Report'
                  : getAttributeValue(space, 'Bambora Stripe Migration') ===
                    'Migrated'
                    ? 'Show Failed Bambora Payments Report'
                    : 'Show Failed Payments Report'}
              </button>
            </div>
            {!showFailedBamboraPaymentsReport ? null : (
              <div className="row">
                <div>
                  <BamboraFailedPayments
                    allMembers={members}
                    getFailedPayments={getFailedPayments}
                    paymentHistory={FAILEDpaymentHistory}
                    FAILEDpaymentHistoryLoading={FAILEDpaymentHistoryLoading}
                    getSuccessfulPayments={getSuccessfulPayments}
                    successfulPaymentHistory={SUCCESSFULpaymentHistory}
                    SUCCESSFULpaymentHistoryLoading={
                      SUCCESSFULpaymentHistoryLoading
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {(Utils.getAttributeValue(space, 'Billing Company') !== 'Bambora' &&
          Utils.getAttributeValue(space, 'Billing Company') !== 'Stripe') ||
        !Utils.isMemberOf(profile, 'Role::Program Managers') ? (
          <div />
        ) : (
          <div
            style={{ margin: '20px 0px 0px 10px' }}
            id="additional-services-report"
          >
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowAdditionalServicesReport(
                    showAdditionalServicesReport ? false : true,
                  );
                  document.getElementById('failed-report').scrollIntoView();
                }}
              >
                {showAdditionalServicesReport
                  ? 'Hide Additional Services Report'
                  : 'Show Additional Services Report'}
              </button>
            </div>
            {!showAdditionalServicesReport ? null : (
              <div className="row">
                <div>
                  <AdditionalServicesReportContainer
                    allMembers={members}
                    profile={profile}
                    space={space}
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {Utils.getAttributeValue(space, 'Billing Company') !== 'Stripe' ||
        !Utils.isMemberOf(profile, 'Role::Program Managers') ? (
          <div />
        ) : (
          <div style={{ margin: '20px 0px 0px 10px' }} id="failed-report">
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowFailedPaymentsReport(
                    showFailedPaymentsReport ? false : true,
                  );
                  document.getElementById('failed-report').scrollIntoView();
                }}
              >
                {showFailedPaymentsReport
                  ? 'Hide Failed Payments Report'
                  : 'Show Failed Payments Report'}
              </button>
            </div>
            {!showFailedPaymentsReport ? null : (
              <div className="row">
                <div>
                  <StripeFailedPayments
                    allMembers={members}
                    getFailedPayments={getFailedPayments}
                    paymentHistory={FAILEDpaymentHistory}
                    FAILEDpaymentHistoryLoading={FAILEDpaymentHistoryLoading}
                    getSuccessfulPayments={getSuccessfulPayments}
                    successfulPaymentHistory={SUCCESSFULpaymentHistory}
                    SUCCESSFULpaymentHistoryLoading={
                      SUCCESSFULpaymentHistoryLoading
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {Utils.getAttributeValue(space, 'Billing Company') !== 'PaySmart' ||
        !Utils.isMemberOf(profile, 'Role::Program Managers') ? (
          <div />
        ) : (
          <div style={{ margin: '20px 0px 0px 10px' }} id="failed-report">
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowFailedPaymentsReport(
                    showFailedPaymentsReport ? false : true,
                  );
                  document.getElementById('failed-report').scrollIntoView();
                }}
              >
                {showFailedPaymentsReport
                  ? 'Hide Failed Payments Report'
                  : 'Show Failed Payments Report'}
              </button>
            </div>
            {!showFailedPaymentsReport ? null : (
              <div className="row">
                <div>
                  <PaysmartFailedPayments
                    getFailedPayments={getFailedPayments}
                    paymentHistory={FAILEDpaymentHistory}
                    FAILEDpaymentHistoryLoading={FAILEDpaymentHistoryLoading}
                    allMembers={members}
                    getSuccessfulPayments={getSuccessfulPayments}
                    successfulPaymentHistory={SUCCESSFULpaymentHistory}
                    SUCCESSFULpaymentHistoryLoading={
                      SUCCESSFULpaymentHistoryLoading
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {Utils.getAttributeValue(space, 'Billing Company') !== 'PaySmart' ||
        !Utils.isMemberOf(profile, 'Role::Program Managers') ? (
          <div />
        ) : (
          <div style={{ margin: '20px 0px 0px 10px' }} id="failed-report">
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowOverduesReport(showOverduesReport ? false : true);
                  document.getElementById('failed-report').scrollIntoView();
                }}
              >
                {showOverduesReport
                  ? 'Hide Overdue Payments Report'
                  : 'Show Overdue Payments Report'}
              </button>
            </div>
            {!showOverduesReport ? null : (
              <div className="row">
                <div>
                  <PaysmartOverdues
                    getOverdues={getOverdues}
                    overdues={overdues}
                    overduesLoading={overduesLoading}
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {Utils.getAttributeValue(space, 'Billing Company') !== 'Stripe' ||
        !Utils.isMemberOf(profile, 'Billing') ? (
          <div />
        ) : (
          <div
            style={{ margin: '20px 0px 0px 10px' }}
            id="stripe-billing-transactions"
          >
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowStripeBillingTransactions(
                    showStripeBillingTransactions ? false : true,
                  );
                  document
                    .getElementById('stripe-billing-transactions')
                    .scrollIntoView();
                }}
              >
                {showStripeBillingTransactions
                  ? 'Hide Stripe Billing Transactions'
                  : 'Show Stripe Billing Transactions'}
              </button>
            </div>
            {!showStripeBillingTransactions ? null : (
              <div className="row">
                <div>
                  <StripeBillingTransactions
                    allMembers={members}
                    profile={profile}
                    space={space}
                    fetchCustomerRefunds={fetchCustomerRefunds}
                    setCustomerRefunds={setCustomerRefunds}
                    fetchPaymentHistory={fetchPaymentHistory}
                    setPaymentHistory={setPaymentHistory}
                    SUCCESSFULpaymentHistory={SUCCESSFULpaymentHistory}
                    SUCCESSFULpaymentHistoryLoading={
                      SUCCESSFULpaymentHistoryLoading
                    }
                    CHARGESpaymentHistory={CHARGESpaymentHistory}
                    CHARGESpaymentHistoryLoading={CHARGESpaymentHistoryLoading}
                    fetchPOSOrders={fetchPOSOrders}
                    posOrdersLoading={posOrdersLoading}
                    posOrders={posOrders}
                    customerRefunds={customerRefunds}
                    customerRefundsLoading={customerRefundsLoading}
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {Utils.getAttributeValue(space, 'Billing Company') !== 'Stripe' ||
        !Utils.isMemberOf(profile, 'Billing') ? (
          <div />
        ) : (
          <div
            style={{ margin: '20px 0px 0px 10px' }}
            id="stripe-membership-transactions"
          >
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  setShowStripeMembershipTransactions(
                    showStripeMembershipTransactions ? false : true,
                  );
                  document
                    .getElementById('stripe-billing-transactions')
                    .scrollIntoView();
                }}
              >
                {showStripeMembershipTransactions
                  ? 'Hide Stripe Membership Transactions'
                  : 'Show Stripe Membership Transactions'}
              </button>
            </div>
            {!showStripeMembershipTransactions ? null : (
              <div className="row">
                <div>
                  <StripeMembershipTransactions
                    allMembers={members}
                    profile={profile}
                    space={space}
                    fetchPaymentHistory={fetchPaymentHistory}
                    setPaymentHistory={setPaymentHistory}
                    SUCCESSFULpaymentHistory={SUCCESSFULpaymentHistory}
                    SUCCESSFULpaymentHistoryLoading={
                      SUCCESSFULpaymentHistoryLoading
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}
        {Utils.getAttributeValue(space, 'Bambora Stripe Migration') ===
          'Migrated' && (
          <div style={{ margin: '20px 0px 0px 10px' }}>
            <div className="row">
              <button
                type="button"
                className="btn btn-primary report-btn-default"
                disabled={!dummyFormLoaded}
                onClick={e => {
                  document.location =
                    '/#/kapps/gbmembers/MigratingBamboraToStripe?review';
                }}
              >
                View Migration Details
              </button>
            </div>
          </div>
        )}
        <CoreForm
          kapp="gbmembers"
          form="dummy-form"
          loaded={singleSetDummyFormLoaded(dummyFormLoaded, setDummyFormLoaded)}
        />
      </div>
    )}
  </div>
);

export const ReportsContainer = compose(
  connect(
    mapStateToProps,
    mapDispatchToProps,
  ),
  withState('showMemberActivityReport', 'setShowMemberActivityReport', false),
  withState('showBirthdaysReport', 'setBirthdaysReport', false),
  withState('showLastAttendance', 'setShowLastAttendance', false),
  withState('showMostAttendance', 'setShowMostAttendance', false),
  withState('showMemberFinancialStats', 'setShowMemberFinancialStats', false),
  withState('showMemberStatistics', 'setShowMemberStatistics', false),
  withState('showMemberFinancialReport', 'setShowMemberFinancialReport', false),
  withState('showInactiveMembers', 'setShowInactiveMembers', false),
  withState('showLeadActivityReport', 'setShowLeadActivityReport', false),
  withState('showPDDailyReport', 'setShowPDDailyReport', false),
  withState('showGBOnlineReport', 'setShowGBOnlineReport', false),
  withState('showServicesReport', 'setServicesReport', false),
  withState('showResumingReport', 'setResumingReport', false),
  withState('showInactiveChart', 'setShowInactiveChart', false),
  withState('showVariationsReport', 'setShowVariationsReport', false),
  withState('showDescrepenciesReport', 'setShowDescrepenciesReport', false),
  withState(
    'showFailedBamboraPaymentsReport',
    'setShowFailedBamboraPaymentsReport',
    false,
  ),
  withState('showFailedPaymentsReport', 'setShowFailedPaymentsReport', false),
  withState('showOverduesReport', 'setShowOverduesReport', false),
  withState(
    'showStripeBillingTransactions',
    'setShowStripeBillingTransactions',
    false,
  ),
  withState(
    'showStripeMembershipTransactions',
    'setShowStripeMembershipTransactions',
    false,
  ),
  withState(
    'showAdditionalServicesReport',
    'setShowAdditionalServicesReport',
    false,
  ),
  withState('dummyFormLoaded', 'setDummyFormLoaded', false),
  withHandlers({
    singleSetDummyFormLoaded: () => (dummyFormLoaded, setDummyFormLoaded) => {
      if (!dummyFormLoaded) {
        setTimeout(function() {
          setDummyFormLoaded(true);
        }, 5000);
      }
    },
    fetchLeads: ({ fetchLeads }) => () => {
      fetchLeads({});
    },
    updatePreferences: ({ updateReportPreferences }) => (key, value) => {
      updateReportPreferences({ key, reportPreferences: value });
    },
    getInactiveCustomersCount: ({
      fetchInactiveCustomersCount,
      setInactiveCustomersCount,
      addNotification,
      setSystemError,
      space,
    }) => (dateRange, fromDate, toDate) => {
      if (!dateRange) {
        dateRange = 'last_30_days';
      }

      if (dateRange === 'last_30_days') {
        fromDate = moment()
          .subtract(30, 'days')
          .format('DD-MM-YYYY');
        toDate = moment().format('DD-MM-YYYY');
      } else if (dateRange === 'last_month') {
        fromDate = moment()
          .subtract(1, 'months')
          .startOf('month')
          .format('DD-MM-YYYY');
        toDate = moment()
          .subtract(1, 'months')
          .endOf('month')
          .format('DD-MM-YYYY');
      } else if (dateRange === 'last_3_months') {
        fromDate = moment()
          .subtract(3, 'months')
          .startOf('month')
          .format('DD-MM-YYYY');
        toDate = moment()
          .subtract(1, 'months')
          .endOf('month')
          .format('DD-MM-YYYY');
      } else if (dateRange === 'last_6_months') {
        fromDate = moment()
          .subtract(6, 'months')
          .startOf('month')
          .format('DD-MM-YYYY');
        toDate = moment()
          .subtract(1, 'months')
          .endOf('month')
          .format('DD-MM-YYYY');
      } else if (dateRange === 'last_year') {
        fromDate = moment()
          .subtract(1, 'years')
          .startOf('month')
          .format('DD-MM-YYYY');
        toDate = moment()
          .subtract(1, 'months')
          .endOf('month')
          .format('DD-MM-YYYY');
      } else if (dateRange === 'custom') {
        fromDate = moment(fromDate, 'YYYY-MM-DD').format('DD-MM-YYYY');
        toDate = moment(toDate, 'YYYY-MM-DD').format('DD-MM-YYYY');
      }

      fetchInactiveCustomersCount({
        fromDate: fromDate,
        toDate: toDate,
        setInactiveCustomersCount: setInactiveCustomersCount,
        setSystemError: setSystemError,
        addNotification: addNotification,
        useSubAccount:
          getAttributeValue(space, 'PaySmart SubAccount') === 'YES'
            ? true
            : false,
      });
    },
    getVariationCustomers: ({
      fetchVariationCustomers,
      setVariationCustomers,
      addNotification,
      setSystemError,
    }) => () => {
      fetchVariationCustomers({
        setVariationCustomers: setVariationCustomers,
        setSystemError: setSystemError,
        addNotification: addNotification,
      });
    },
    getFailedPayments: ({
      fetchPaymentHistory,
      setPaymentHistory,
      addNotification,
      setSystemError,
      space,
    }) => () => {
      fetchPaymentHistory({
        paymentType: 'FAILED',
        paymentMethod: 'ALL',
        paymentSource: 'ALL',
        dateField: 'PAYMENT',
        dateFrom: moment()
          .subtract(7, 'month')
          .format('YYYY-MM-DD'),
        dateTo: moment().format('YYYY-MM-DD'),
        setPaymentHistory: setPaymentHistory,
        internalPaymentType: 'client_failed',
        addNotification: addNotification,
        setSystemError: setSystemError,
        bamboraCutoverDate: getAttributeValue(space, 'Bambora Cutoff Date'),
        stripeCutoverDate: getAttributeValue(space, 'Stripe Cutover Date'),
        useSubAccount:
          getAttributeValue(space, 'PaySmart SubAccount') === 'YES'
            ? true
            : false,
      });
    },
    getSuccessfulPayments: ({
      fetchPaymentHistory,
      setPaymentHistory,
      addNotification,
      setSystemError,
      space,
    }) => () => {
      fetchPaymentHistory({
        paymentType: 'SUCCESSFUL',
        paymentMethod: 'ALL',
        paymentSource: 'ALL',
        dateField: 'PAYMENT',
        dateFrom: moment()
          .subtract(1, 'month')
          .format('YYYY-MM-DD'),
        dateTo: moment().format('YYYY-MM-DD'),
        setPaymentHistory: setPaymentHistory,
        internalPaymentType: 'client_successful',
        addNotification: addNotification,
        setSystemError: setSystemError,
        bamboraCutoverDate: getAttributeValue(space, 'Bambora Cutoff Date'),
        stripeCutoverDate: getAttributeValue(space, 'Stripe Cutover Date'),
        useSubAccount:
          getAttributeValue(space, 'PaySmart SubAccount') === 'YES'
            ? true
            : false,
      });
    },
    getOverdues: ({
      fetchOverdues,
      setOverdues,
      addNotification,
      setSystemError,
      space,
      profile,
    }) => () => {
      fetchOverdues({
        setOverdues: setOverdues,
        addNotification: addNotification,
        setSystemError: setSystemError,
        timezone: getTimezone(profile.timezone, space.defaultTimezone),
        useSubAccount:
          getAttributeValue(space, 'PaySmart SubAccount') === 'YES'
            ? true
            : false,
      });
    },
    getAdditionalServices: ({
      fetchAdditionalServices,
      setAdditionalServices,
      addNotification,
      setSystemError,
    }) => () => {
      fetchAdditionalServices({
        setAdditionalServices: setAdditionalServices,
        addNotification: addNotification,
        setSystemError: setSystemError,
      });
    },
  }),
  lifecycle({
    UNSAFE_componentWillReceiveProps(nextProps) {
      $('.content')
        .parent('div')[0]
        .scrollIntoView(true);
    },
    UNSAFE_componentWillMount() {
      moment.locale(
        this.props.profile.preferredLocale === null
          ? this.props.space.defaultLocale
          : this.props.profile.preferredLocale,
      );
      /*      if (this.props.memberInitialLoadComplete) {
        this.props.fetchMembers({
          membersNextPageToken: 'LOAD_COMPLETE',
          memberInitialLoadComplete: this.props.memberInitialLoadComplete,
          memberLastFetchTime: this.props.memberLastFetchTime,
        }); 
      } */
    },
    componentDidMount() {
      this.props.setSidebarDisplayType('members');
    },
    componentWillUnmount() {},
  }),
)(ReportsView);
