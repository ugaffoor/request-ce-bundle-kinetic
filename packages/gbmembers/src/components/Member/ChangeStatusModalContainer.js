import React, { Component } from 'react';
import { ModalContainer, ModalDialog } from 'react-modal-dialog-react16';
import { connect } from 'react-redux';
import { getJson } from '../Member/MemberUtils';
import moment from 'moment';
import { compose } from 'recompose';
import $ from 'jquery';
import { KappNavLink as NavLink } from 'common';
import { Utils } from 'common';
import { getAttributeValue } from '../../lib/react-kinops-components/src/utils';

const mapStateToProps = state => ({});
const mapDispatchToProps = {};

export class ChangeStatusModal extends Component {
  handleClick = () => this.setState({ isShowingModal: true });
  handleClose = () => {
    this.setState({ isShowingModal: false });
    this.props.setShowChangeStatusModal(false);
  };
  constructor(props) {
    super(props);
    this.statusValues = props.memberStatusValues;
    this.parentMember = this.getParentMember();
    this.state = {};
  }
  UNSAFE_componentWillReceiveProps(nextProps) {}
  UNSAFE_componentWillMount() {
    this.setState({ isShowingModal: this.props.isShowingModal });
  }

  isSingleBiller() {
    var parentMember = this.props.memberItem.values['Billing Parent Member'];
    var familyMembers = this.props.memberItem.values['Billing Family Members'];

    if (
      (this.props.memberItem.id === parentMember ||
        parentMember === undefined ||
        parentMember === null) &&
      this.props.memberItem.values['Billing User'] === 'YES'
    ) {
      if (familyMembers !== null && familyMembers !== undefined) {
        var dependants = [...new Set(JSON.parse(familyMembers))];
        if (dependants.length === 0 || dependants.length === 1) {
          return true;
        }
      } else {
        return true;
      }
    }
    return false;
  }
  isPrimaryBiller() {
    //    var parentMember=this.props.memberItem.values['Billing Parent Member'];
    var familyMembers = this.props.memberItem.values['Billing Family Members'];

    //   	if (this.props.memberItem.id===parentMember && familyMembers!==null && familyMembers!==undefined){
    if (familyMembers !== null && familyMembers !== undefined) {
      var dependants = [...new Set(JSON.parse(familyMembers))];
      var isPrimary = false;
      dependants.forEach(id => {
        if (id !== this.props.memberItem.id) {
          isPrimary = true;
        }
      });
      return isPrimary;
    }
    return false;
  }
  isDependantMember() {
    var parentMember = this.props.memberItem.values['Billing Parent Member'];

    if (
      parentMember !== undefined &&
      parentMember !== null &&
      this.props.memberItem.id !== parentMember
    ) {
      return true;
    }
    return false;
  }
  getParentMember() {
    var parentMember = this.props.memberItem.values['Billing Parent Member'];
    var idx = this.props.allMembers.findIndex(
      member => parentMember === member.id,
    );
    if (idx !== -1) {
      return this.props.allMembers[idx];
    }

    return this.props.memberItem;
  }
  render() {
    const parentMemberId = this.props.memberItem.values[
      'Billing Parent Member'
    ];
    const parentMember = parentMemberId
      ? (this.props.allMembers || []).find(m => m.id === parentMemberId)
      : null;
    const bamboraMigrated =
      this.props.billingCompany === 'Bambora' &&
      getAttributeValue(this.props.space, 'Bambora Stripe Migration') ===
        'YES' &&
      ((this.props.memberItem.values['Billing Customer Id'] || '').startsWith(
        'cus_',
      ) ||
        !!(
          parentMember &&
          (parentMember.values['Billing Customer Id'] || '').startsWith('cus_')
        ));
    const recordBillingCompany =
      this.props.billingCompany === 'Bambora' &&
      getAttributeValue(this.props.space, 'Bambora Stripe Migration') ===
        'YES' &&
      ((this.props.memberItem.values['Billing Customer Id'] || '').startsWith(
        'cus_',
      ) ||
        !!(
          parentMember &&
          (parentMember.values['Billing Customer Id'] || '').startsWith('cus_')
        ))
        ? 'stripe'
        : this.props.billingCompany.toLowerCase();

    return (
      <div onClick={this.handleClick}>
        <ModalContainer onClose={this.handleClose}>
          <ModalDialog
            className="setChangeStatusDialog"
            onClose={this.handleClose}
          >
            <div className="statusOptions">
              {!bamboraMigrated &&
                getAttributeValue(
                  this.props.space,
                  'Bambora Stripe Migration',
                ) === 'YES' && (
                  <span className="cell">
                    <tr style={{ color: 'red', fontSize: '20px' }}>
                      <td>
                        While in the process of Migrating to Stripe, a Member
                        not already migrated cannot be altered.
                      </td>
                    </tr>
                  </span>
                )}
              <form>
                <tbody>
                  {(this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    this.isPrimaryBiller() && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="resume">Resume Frozen Member</h2>
                            <h4>Primary Family Member</h4>
                            <span>
                              The member selected{' '}
                              <b>
                                {this.props.memberItem.values['First Name']}{' '}
                                {this.props.memberItem.values['Last Name']}
                              </b>{' '}
                              is the Primary family member.
                            </span>
                            <br />
                            <span>
                              If you only wish to Resume this member only and
                              NOT the dependant members, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Switch the Billing Member to one of the
                                dependant members.
                              </li>
                              {this.props.billingCompany === 'Bambora' ||
                              this.props.billingCompany === 'Stripe' ? (
                                <li>
                                  Complete the {this.props.billingCompany}{' '}
                                  Submit Billing Changes form to remove
                                  dependant members from billing.
                                </li>
                              ) : (
                                <li>
                                  Complete the {this.props.billingCompany} Setup
                                  Biller Details(Family) form to remove
                                  dependant members from billing.
                                </li>
                              )}
                              <li>
                                Set this student's status to Frozen(Edit member
                                details), after completing the above form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                        <tr>
                          <td>
                            <span>
                              If you wish to Resume this member and ALL
                              dependant members, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Click{' '}
                                <NavLink
                                  to={`/categories/${
                                    this.props.billingCompany === 'PaySmart'
                                      ? 'billing-registration'
                                      : recordBillingCompany + '-billing'
                                  }/${recordBillingCompany}-resume-frozen-member?id=${
                                    this.props.memberItem.id
                                  }`}
                                  kappSlug={'services'}
                                  className={'nav-link icon-wrapper'}
                                  activeClassName="active"
                                  disabled={
                                    !bamboraMigrated &&
                                    getAttributeValue(
                                      this.props.space,
                                      'Bambora Stripe Migration',
                                    ) === 'YES'
                                  }
                                  style={{
                                    display: 'inline',
                                    pointerEvents:
                                      !bamboraMigrated &&
                                      getAttributeValue(
                                        this.props.space,
                                        'Bambora Stripe Migration',
                                      ) === 'YES'
                                        ? 'none'
                                        : undefined,
                                  }}
                                >
                                  {' '}
                                  here{' '}
                                </NavLink>{' '}
                                to complete a Resume Frozen Member form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {(this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    this.isPrimaryBiller() &&
                    (this.props.billingCompany === 'Bambora' ||
                      this.props.billingCompany === 'Stripe') && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="freeze">Extend Membership Freeze</h2>
                            <span>
                              To extend the freeze for this member and ALL
                              dependant members, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Click{' '}
                                <NavLink
                                  to={`/categories/${recordBillingCompany +
                                    '-billing'}/${recordBillingCompany}-extend-membership-freeze?id=${
                                    this.props.memberItem.id
                                  }`}
                                  kappSlug={'services'}
                                  className={'nav-link icon-wrapper'}
                                  activeClassName="active"
                                  disabled={
                                    !bamboraMigrated &&
                                    getAttributeValue(
                                      this.props.space,
                                      'Bambora Stripe Migration',
                                    ) === 'YES'
                                  }
                                  style={{
                                    display: 'inline',
                                    pointerEvents:
                                      !bamboraMigrated &&
                                      getAttributeValue(
                                        this.props.space,
                                        'Bambora Stripe Migration',
                                      ) === 'YES'
                                        ? 'none'
                                        : undefined,
                                  }}
                                >
                                  {' '}
                                  here{' '}
                                </NavLink>{' '}
                                to complete an Extend Membership Freeze form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {(this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    this.props.memberItem.values['Non Paying'] !== 'YES' &&
                    this.isDependantMember() && (
                      <span className="cell">
                        {this.parentMember.id !== this.props.memberItem.id &&
                          this.parentMember.values['Status'] === 'Active' && (
                            <tr>
                              <td>
                                <h2 className="resume">Resume Frozen Member</h2>
                                <h4>Dependant Family Member</h4>
                                <span>
                                  The member selected{' '}
                                  <b>
                                    {this.props.memberItem.values['First Name']}{' '}
                                    {this.props.memberItem.values['Last Name']}
                                  </b>{' '}
                                  is a dependant family member.
                                </span>
                                <br />
                                <span>
                                  To resume this member, please follow below.
                                </span>
                                <br />
                                <ol>
                                  {this.props.billingCompany === 'Bambora' ||
                                  this.props.billingCompany === 'Stripe' ? (
                                    <li>
                                      Click{' '}
                                      <NavLink
                                        to={`/categories/${
                                          this.props.billingCompany ===
                                          'PaySmart'
                                            ? 'billing-registration'
                                            : recordBillingCompany + '-billing'
                                        }/${recordBillingCompany}-submit-billing-changes?id=${
                                          this.props.memberItem.values[
                                            'Billing Parent Member'
                                          ]
                                        }`}
                                        kappSlug={'services'}
                                        className={'nav-link icon-wrapper'}
                                        activeClassName="active"
                                        disabled={
                                          !bamboraMigrated &&
                                          getAttributeValue(
                                            this.props.space,
                                            'Bambora Stripe Migration',
                                          ) === 'YES'
                                        }
                                        style={{
                                          display: 'inline',
                                          pointerEvents:
                                            !bamboraMigrated &&
                                            getAttributeValue(
                                              this.props.space,
                                              'Bambora Stripe Migration',
                                            ) === 'YES'
                                              ? 'none'
                                              : undefined,
                                        }}
                                      >
                                        {' '}
                                        here{' '}
                                      </NavLink>{' '}
                                      to complete {
                                        this.props.billingCompany
                                      }{' '}
                                      Submit Billing Changes form to add this
                                      student to billing.
                                    </li>
                                  ) : (
                                    <li>
                                      Click{' '}
                                      <NavLink
                                        to={`/categories/${
                                          this.props.billingCompany ===
                                          'PaySmart'
                                            ? 'billing-registration'
                                            : this.props.billingCompany.toLowerCase() +
                                              '-billing'
                                        }/${
                                          this.props.billingCompany ===
                                          'PaySmart'
                                            ? 'setup-biller-details'
                                            : this.props.billingCompany.toLowerCase() +
                                              '-setup-biller-details'
                                        }?id=${
                                          this.props.memberItem.values[
                                            'Billing Parent Member'
                                          ]
                                        }`}
                                        kappSlug={'services'}
                                        className={'nav-link icon-wrapper'}
                                        activeClassName="active"
                                        style={{ display: 'inline' }}
                                      >
                                        {' '}
                                        here{' '}
                                      </NavLink>{' '}
                                      to complete {
                                        this.props.billingCompany
                                      }{' '}
                                      Setup Biller Details(Family) form to add
                                      this student to billing.
                                    </li>
                                  )}
                                  <li>
                                    Set this student's status to Active(Edit
                                    member details), after completing the above
                                    form.
                                  </li>
                                </ol>
                              </td>
                            </tr>
                          )}
                        {this.parentMember.id !== this.props.memberItem.id &&
                          (this.parentMember.values['Status'] === 'Frozen' ||
                            this.parentMember.values['Status'] ===
                              'Pending Freeze') && (
                            <tr>
                              <td>
                                <h2 className="resume">Resume Frozen Member</h2>
                                <h4>Dependant Family Member</h4>
                                <span>
                                  The member selected{' '}
                                  <b>
                                    {this.props.memberItem.values['First Name']}{' '}
                                    {this.props.memberItem.values['Last Name']}
                                  </b>{' '}
                                  is a dependant family member of{' '}
                                  <b>
                                    {this.parentMember.values['First Name']}{' '}
                                    {this.parentMember.values['Last Name']}
                                  </b>
                                  .
                                </span>
                                <br />
                                <span>
                                  If you wish to only Resume this studunt please
                                  follow below.
                                </span>
                                <br />
                                <ol>
                                  <li>
                                    Click{' '}
                                    <NavLink
                                      to={`/Member/${
                                        this.props.memberItem.values[
                                          'Billing Parent Member'
                                        ]
                                      }`}
                                      kappSlug={'gbmembers'}
                                      className={'nav-link icon-wrapper'}
                                      activeClassName="active"
                                      style={{ display: 'inline' }}
                                    >
                                      {' '}
                                      here{' '}
                                    </NavLink>{' '}
                                    to Switch the Billing member{' '}
                                    <b>
                                      {this.parentMember.values['First Name']}{' '}
                                      {this.parentMember.values['Last Name']}
                                    </b>{' '}
                                    to{' '}
                                    <b>
                                      {
                                        this.props.memberItem.values[
                                          'First Name'
                                        ]
                                      }{' '}
                                      {
                                        this.props.memberItem.values[
                                          'Last Name'
                                        ]
                                      }
                                    </b>
                                    .
                                  </li>
                                  {this.props.billingCompany === 'Bambora' ||
                                  this.props.billingCompany === 'Stripe' ? (
                                    <li>
                                      Complete the {this.props.billingCompany}{' '}
                                      Submit Billing Changes form to remove
                                      other members from billing.
                                    </li>
                                  ) : (
                                    <li>
                                      Complete the {this.props.billingCompany}{' '}
                                      Setup Biller Details(Family) form to
                                      remove other members from billing.
                                    </li>
                                  )}
                                  <li>
                                    Complete a Resume Membership Frozen form.
                                  </li>
                                </ol>
                              </td>
                            </tr>
                          )}
                      </span>
                    )}
                  {(this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    this.props.memberItem.values['Non Paying'] !== 'YES' &&
                    this.isDependantMember() &&
                    (this.parentMember.values['Status'] === 'Frozen' ||
                      this.parentMember.values['Status'] ===
                        'Pending Freeze') &&
                    (this.props.billingCompany === 'Bambora' ||
                      this.props.billingCompany === 'Stripe') && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="freeze">Extend Membership Freeze</h2>
                            <h4>Dependant Family Member</h4>
                            <span>
                              To extend the freeze for this member, please
                              follow below. As a dependant member, the freeze
                              extension is managed through the primary member{' '}
                              <b>
                                {this.parentMember.values['First Name']}{' '}
                                {this.parentMember.values['Last Name']}
                              </b>
                              .
                            </span>
                            <br />
                            <ol>
                              <li>
                                Click{' '}
                                <NavLink
                                  to={`/categories/${recordBillingCompany +
                                    '-billing'}/${recordBillingCompany}-extend-membership-freeze?id=${
                                    this.props.memberItem.values[
                                      'Billing Parent Member'
                                    ]
                                  }`}
                                  kappSlug={'services'}
                                  className={'nav-link icon-wrapper'}
                                  activeClassName="active"
                                  disabled={
                                    !bamboraMigrated &&
                                    getAttributeValue(
                                      this.props.space,
                                      'Bambora Stripe Migration',
                                    ) === 'YES'
                                  }
                                  style={{
                                    display: 'inline',
                                    pointerEvents:
                                      !bamboraMigrated &&
                                      getAttributeValue(
                                        this.props.space,
                                        'Bambora Stripe Migration',
                                      ) === 'YES'
                                        ? 'none'
                                        : undefined,
                                  }}
                                >
                                  {' '}
                                  here{' '}
                                </NavLink>{' '}
                                to complete an Extend Membership Freeze form for
                                the primary member.
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {(this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    this.props.memberItem.values['Non Paying'] !== 'YES' &&
                    this.props.memberItem.values['Billing Payment Type'] !==
                      'Cash' &&
                    !this.isPrimaryBiller() &&
                    !this.isDependantMember() &&
                    this.isSingleBiller() && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="resume">Resume Frozen Member</h2>
                            <span>
                              To resume this member, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Click{' '}
                                <NavLink
                                  to={`/categories/${
                                    this.props.billingCompany === 'PaySmart'
                                      ? 'billing-registration'
                                      : recordBillingCompany + '-billing'
                                  }/${recordBillingCompany}-resume-frozen-member?id=${
                                    this.props.memberItem.id
                                  }`}
                                  kappSlug={'services'}
                                  className={'nav-link icon-wrapper'}
                                  activeClassName="active"
                                  disabled={
                                    !bamboraMigrated &&
                                    getAttributeValue(
                                      this.props.space,
                                      'Bambora Stripe Migration',
                                    ) === 'YES'
                                  }
                                  style={{
                                    display: 'inline',
                                    pointerEvents:
                                      !bamboraMigrated &&
                                      getAttributeValue(
                                        this.props.space,
                                        'Bambora Stripe Migration',
                                      ) === 'YES'
                                        ? 'none'
                                        : undefined,
                                  }}
                                >
                                  {' '}
                                  here{' '}
                                </NavLink>{' '}
                                to complete a Resume Frozen Membership form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {(this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    this.props.memberItem.values['Non Paying'] !== 'YES' &&
                    this.props.memberItem.values['Billing Payment Type'] !==
                      'Cash' &&
                    !this.isPrimaryBiller() &&
                    !this.isDependantMember() &&
                    this.isSingleBiller() &&
                    (this.props.billingCompany === 'Bambora' ||
                      this.props.billingCompany === 'Stripe') && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="freeze">Extend Membership Freeze</h2>
                            <span>
                              To extend the freeze for this member, please
                              follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Click{' '}
                                <NavLink
                                  to={`/categories/${recordBillingCompany +
                                    '-billing'}/${recordBillingCompany}-extend-membership-freeze?id=${
                                    this.props.memberItem.id
                                  }`}
                                  kappSlug={'services'}
                                  className={'nav-link icon-wrapper'}
                                  activeClassName="active"
                                  disabled={
                                    !bamboraMigrated &&
                                    getAttributeValue(
                                      this.props.space,
                                      'Bambora Stripe Migration',
                                    ) === 'YES'
                                  }
                                  style={{
                                    display: 'inline',
                                    pointerEvents:
                                      !bamboraMigrated &&
                                      getAttributeValue(
                                        this.props.space,
                                        'Bambora Stripe Migration',
                                      ) === 'YES'
                                        ? 'none'
                                        : undefined,
                                  }}
                                >
                                  {' '}
                                  here{' '}
                                </NavLink>{' '}
                                to complete an Extend Membership Freeze form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {(this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    !this.isPrimaryBiller() &&
                    !this.isDependantMember() &&
                    (this.props.memberItem.values['Non Paying'] === 'YES' ||
                      this.props.memberItem.values['Billing Payment Type'] ===
                        'Cash' ||
                      this.props.memberItem.values['Billing User'] ===
                        undefined ||
                      this.props.memberItem.values['Billing User'] === null ||
                      this.props.memberItem.values['Billing User'] === '') && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="resume">Resume Frozen Member</h2>
                            <span>
                              To resume this member, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Set this student's status to Active(Edit member
                                details).
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {this.props.memberItem.values['Status'] === 'Active' &&
                    this.isPrimaryBiller() && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="freeze">Freeze Member</h2>
                            <h4>Primary Family Member</h4>
                            <span>
                              The member selected{' '}
                              <b>
                                {this.props.memberItem.values['First Name']}{' '}
                                {this.props.memberItem.values['Last Name']}
                              </b>{' '}
                              is the Primary family member.
                            </span>
                            <br />
                            <span>
                              If you only wish to Freeze this member only and
                              NOT the dependant members, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Switch the Billing Member to one of the
                                dependant members.
                              </li>
                              {this.props.billingCompany === 'Bambora' ||
                              this.props.billingCompany === 'Stripe' ? (
                                <li>
                                  Complete the {this.props.billingCompany}{' '}
                                  Submit Billing Changes form to remove this
                                  student from billing.
                                </li>
                              ) : (
                                <li>
                                  Complete the {this.props.billingCompany} Setup
                                  Biller Details(Family) form to remove this
                                  student from billing.
                                </li>
                              )}
                              <li>
                                Set this student's status to Frozen(Edit member
                                details), after completing the above form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                        <tr>
                          <td>
                            <span>
                              If you wish to Freeze this member and ALL
                              dependant members, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Click{' '}
                                <NavLink
                                  to={`/categories/${
                                    this.props.billingCompany === 'PaySmart'
                                      ? 'billing-registration'
                                      : recordBillingCompany + '-billing'
                                  }/${
                                    this.props.billingCompany === 'PaySmart'
                                      ? 'membership-freeze'
                                      : recordBillingCompany +
                                        '-membership-freeze'
                                  }?id=${this.props.memberItem.id}`}
                                  kappSlug={'services'}
                                  className={'nav-link icon-wrapper'}
                                  activeClassName="active"
                                  disabled={
                                    !bamboraMigrated &&
                                    getAttributeValue(
                                      this.props.space,
                                      'Bambora Stripe Migration',
                                    ) === 'YES'
                                  }
                                  style={{
                                    display: 'inline',
                                    pointerEvents:
                                      !bamboraMigrated &&
                                      getAttributeValue(
                                        this.props.space,
                                        'Bambora Stripe Migration',
                                      ) === 'YES'
                                        ? 'none'
                                        : undefined,
                                  }}
                                >
                                  {' '}
                                  here{' '}
                                </NavLink>{' '}
                                to complete a Membership Freeze form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {this.props.memberItem.values['Status'] === 'Active' &&
                    this.props.memberItem.values['Non Paying'] !== 'YES' &&
                    this.isDependantMember() && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="freeze">Freeze Member</h2>
                            <h4>Dependant Family Member</h4>
                            <span>
                              The member selected{' '}
                              <b>
                                {this.props.memberItem.values['First Name']}{' '}
                                {this.props.memberItem.values['Last Name']}
                              </b>{' '}
                              is a dependant family member.
                            </span>
                            <br />
                            <span>
                              To freeze this member, please follow below.
                            </span>
                            <br />
                            <ol>
                              {this.props.billingCompany === 'Bambora' ||
                              this.props.billingCompany === 'Stripe' ? (
                                <li>
                                  Click{' '}
                                  <NavLink
                                    to={`/categories/${
                                      this.props.billingCompany === 'PaySmart'
                                        ? 'billing-registration'
                                        : recordBillingCompany + '-billing'
                                    }/${recordBillingCompany}-submit-billing-changes?id=${
                                      this.props.memberItem.values[
                                        'Billing Parent Member'
                                      ]
                                    }`}
                                    kappSlug={'services'}
                                    className={'nav-link icon-wrapper'}
                                    activeClassName="active"
                                    disabled={
                                      !bamboraMigrated &&
                                      getAttributeValue(
                                        this.props.space,
                                        'Bambora Stripe Migration',
                                      ) === 'YES'
                                    }
                                    style={{
                                      display: 'inline',
                                      pointerEvents:
                                        !bamboraMigrated &&
                                        getAttributeValue(
                                          this.props.space,
                                          'Bambora Stripe Migration',
                                        ) === 'YES'
                                          ? 'none'
                                          : undefined,
                                    }}
                                  >
                                    {' '}
                                    here{' '}
                                  </NavLink>{' '}
                                  to complete {this.props.billingCompany} Submit
                                  Billing Changes form to remove this student
                                  from billing.
                                </li>
                              ) : (
                                <li>
                                  Click{' '}
                                  <NavLink
                                    to={`/categories/${
                                      this.props.billingCompany === 'PaySmart'
                                        ? 'billing-registration'
                                        : this.props.billingCompany.toLowerCase() +
                                          '-billing'
                                    }/${
                                      this.props.billingCompany === 'PaySmart'
                                        ? 'setup-biller-details'
                                        : this.props.billingCompany.toLowerCase() +
                                          '-setup-biller-details'
                                    }?id=${
                                      this.props.memberItem.values[
                                        'Billing Parent Member'
                                      ]
                                    }`}
                                    kappSlug={'services'}
                                    className={'nav-link icon-wrapper'}
                                    activeClassName="active"
                                    style={{ display: 'inline' }}
                                  >
                                    {' '}
                                    here{' '}
                                  </NavLink>{' '}
                                  to complete {this.props.billingCompany} Setup
                                  Biller Details(Family) form to remove this
                                  student from billing.
                                </li>
                              )}
                              <li>
                                Set this student's status to Frozen(Edit member
                                details), after completing the above form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {this.props.memberItem.values['Status'] === 'Active' &&
                    this.props.memberItem.values['Non Paying'] === 'YES' && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="freeze">Freeze Member</h2>
                            <h4>Non Paying Member</h4>
                            <span>
                              The member selected{' '}
                              <b>
                                {this.props.memberItem.values['First Name']}{' '}
                                {this.props.memberItem.values['Last Name']}
                              </b>{' '}
                              is a Non Paying member.
                            </span>
                            <br />
                            <span>
                              To freeze this member, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Set this student's status to Frozen(Edit member
                                details).
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {this.props.memberItem.values['Status'] === 'Active' &&
                    this.props.memberItem.values['Non Paying'] !== 'YES' &&
                    !this.isPrimaryBiller() &&
                    !this.isDependantMember() &&
                    (this.props.memberItem.values['Billing Payment Type'] ===
                      'Cash' ||
                      this.props.memberItem.values['Billing User'] ===
                        undefined ||
                      this.props.memberItem.values['Billing User'] === null ||
                      this.props.memberItem.values['Billing User'] === '') && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="freeze">Freeze Member</h2>
                            <span>
                              To freeze this member, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Set this student's status to Freeze(Edit member
                                details).
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {this.props.memberItem.values['Status'] === 'Active' &&
                    this.props.memberItem.values['Non Paying'] !== 'YES' &&
                    this.props.memberItem.values['Billing Payment Type'] !==
                      'Cash' &&
                    !this.isPrimaryBiller() &&
                    !this.isDependantMember() &&
                    this.isSingleBiller() && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="freeze">Freeze Member</h2>
                            <span>
                              To freeze this member, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Click{' '}
                                <NavLink
                                  to={`/categories/${
                                    this.props.billingCompany === 'PaySmart'
                                      ? 'billing-registration'
                                      : recordBillingCompany + '-billing'
                                  }/${
                                    this.props.billingCompany === 'PaySmart'
                                      ? 'membership-freeze'
                                      : recordBillingCompany +
                                        '-membership-freeze'
                                  }?id=${this.props.memberItem.id}`}
                                  kappSlug={'services'}
                                  className={'nav-link icon-wrapper'}
                                  activeClassName="active"
                                  disabled={
                                    !bamboraMigrated &&
                                    getAttributeValue(
                                      this.props.space,
                                      'Bambora Stripe Migration',
                                    ) === 'YES'
                                  }
                                  style={{
                                    display: 'inline',
                                    pointerEvents:
                                      !bamboraMigrated &&
                                      getAttributeValue(
                                        this.props.space,
                                        'Bambora Stripe Migration',
                                      ) === 'YES'
                                        ? 'none'
                                        : undefined,
                                  }}
                                >
                                  {' '}
                                  here{' '}
                                </NavLink>{' '}
                                to complete a Membership Freeze form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {(this.props.memberItem.values['Status'] === 'Active' ||
                    this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    this.props.memberItem.values['Non Paying'] !== 'YES' &&
                    this.isPrimaryBiller() && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="cancel">Cancel Member</h2>
                            <h4>Primary Family Member</h4>
                            <span>
                              The member selected{' '}
                              <b>
                                {this.props.memberItem.values['First Name']}{' '}
                                {this.props.memberItem.values['Last Name']}
                              </b>{' '}
                              is the Primary family member.
                            </span>
                            <br />
                            <span>
                              If you only wish to Cancel this member only and
                              NOT the dependant members, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Switch the Billing Member to one of the
                                dependant members.
                              </li>
                              {this.props.billingCompany === 'Bambora' ||
                              this.props.billingCompany === 'Stripe' ? (
                                <li>
                                  Complete the {this.props.billingCompany}{' '}
                                  Submit Billing Changes form to remove this
                                  student from billing.
                                </li>
                              ) : (
                                <li>
                                  Complete the {this.props.billingCompany} Setup
                                  Biller Details(Family) form to remove this
                                  student from billing.
                                </li>
                              )}
                              <li>
                                Set this student's status to Inactive(Edit
                                member details), after completing the above
                                form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                        <tr>
                          <td>
                            <span>
                              If you wish to Cancel this member and ALL
                              dependant members, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Click{' '}
                                <NavLink
                                  to={`/categories/${
                                    this.props.billingCompany === 'PaySmart'
                                      ? 'billing-registration'
                                      : recordBillingCompany + '-billing'
                                  }/${
                                    this.props.billingCompany === 'PaySmart'
                                      ? 'member-cancellation'
                                      : recordBillingCompany +
                                        '-member-cancellation'
                                  }?id=${this.props.memberItem.id}`}
                                  kappSlug={'services'}
                                  className={'nav-link icon-wrapper'}
                                  activeClassName="active"
                                  disabled={
                                    !bamboraMigrated &&
                                    getAttributeValue(
                                      this.props.space,
                                      'Bambora Stripe Migration',
                                    ) === 'YES'
                                  }
                                  style={{
                                    display: 'inline',
                                    pointerEvents:
                                      !bamboraMigrated &&
                                      getAttributeValue(
                                        this.props.space,
                                        'Bambora Stripe Migration',
                                      ) === 'YES'
                                        ? 'none'
                                        : undefined,
                                  }}
                                >
                                  {' '}
                                  here{' '}
                                </NavLink>{' '}
                                to complete a Member Cancellation form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {(this.props.memberItem.values['Status'] === 'Active' ||
                    this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    this.props.memberItem.values['Non Paying'] !== 'YES' &&
                    this.isDependantMember() && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="cancel">Cancel Member</h2>
                            <h4>Dependant Family Member</h4>
                            <span>
                              The member selected{' '}
                              <b>
                                {this.props.memberItem.values['First Name']}{' '}
                                {this.props.memberItem.values['Last Name']}
                              </b>{' '}
                              is a dependant family member.
                            </span>
                            <br />
                            <span>
                              To cancel this member, please follow below.
                            </span>
                            <br />
                            <ol>
                              {this.props.billingCompany === 'Bambora' ||
                              this.props.billingCompany === 'Stripe' ? (
                                <li>
                                  Click{' '}
                                  <NavLink
                                    to={`/categories/${
                                      this.props.billingCompany === 'PaySmart'
                                        ? 'billing-registration'
                                        : recordBillingCompany + '-billing'
                                    }/${
                                      this.props.billingCompany === 'PaySmart'
                                        ? 'billing-registration'
                                        : recordBillingCompany
                                    }-submit-billing-changes?id=${
                                      this.props.memberItem.values[
                                        'Billing Parent Member'
                                      ]
                                    }`}
                                    kappSlug={'services'}
                                    className={'nav-link icon-wrapper'}
                                    activeClassName="active"
                                    disabled={
                                      !bamboraMigrated &&
                                      getAttributeValue(
                                        this.props.space,
                                        'Bambora Stripe Migration',
                                      ) === 'YES'
                                    }
                                    style={{
                                      display: 'inline',
                                      pointerEvents:
                                        !bamboraMigrated &&
                                        getAttributeValue(
                                          this.props.space,
                                          'Bambora Stripe Migration',
                                        ) === 'YES'
                                          ? 'none'
                                          : undefined,
                                    }}
                                  >
                                    {' '}
                                    here{' '}
                                  </NavLink>{' '}
                                  to complete {this.props.billingCompany} Submit
                                  Billing Changes form to remove this student
                                  from billing.
                                </li>
                              ) : (
                                <li>
                                  Click{' '}
                                  <NavLink
                                    to={`/categories/${
                                      this.props.billingCompany === 'PaySmart'
                                        ? 'billing-registration'
                                        : this.props.billingCompany.toLowerCase() +
                                          '-billing'
                                    }/${
                                      this.props.billingCompany === 'PaySmart'
                                        ? 'setup-biller-details'
                                        : this.props.billingCompany.toLowerCase() +
                                          '-setup-biller-details'
                                    }?id=${
                                      this.props.memberItem.values[
                                        'Billing Parent Member'
                                      ]
                                    }`}
                                    kappSlug={'services'}
                                    className={'nav-link icon-wrapper'}
                                    activeClassName="active"
                                    style={{ display: 'inline' }}
                                  >
                                    {' '}
                                    here{' '}
                                  </NavLink>{' '}
                                  to complete {this.props.billingCompany} Setup
                                  Biller Details(Family) form to remove this
                                  student from billing.
                                </li>
                              )}
                              <li>
                                Set this student's status to Inactive(Edit
                                member details), after completing the above
                                form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {(this.props.memberItem.values['Status'] === 'Active' ||
                    this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    this.props.memberItem.values['Non Paying'] === 'YES' && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="cancel">Cancel Member</h2>
                            <h4>Non Paying Member</h4>
                            <span>
                              The member selected{' '}
                              <b>
                                {this.props.memberItem.values['First Name']}{' '}
                                {this.props.memberItem.values['Last Name']}
                              </b>{' '}
                              is a Non Paying member.
                            </span>
                            <br />
                            <span>
                              To cancel this member, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Set this student's status to Inactive(Edit
                                member details).
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {(this.props.memberItem.values['Status'] === 'Active' ||
                    this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    this.props.memberItem.values['Non Paying'] !== 'YES' &&
                    !this.isPrimaryBiller() &&
                    !this.isDependantMember() &&
                    (this.props.memberItem.values['Billing Payment Type'] ===
                      'Cash' ||
                      this.props.memberItem.values['Billing User'] ===
                        undefined ||
                      this.props.memberItem.values['Billing User'] === null ||
                      this.props.memberItem.values['Billing User'] === '') && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="cancel">Cancel Member</h2>
                            <span>
                              To cancel this member, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Set this student's status to Inactive(Edit
                                member details).
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {this.props.memberItem.values['Status'] === 'Active' &&
                    this.props.memberItem.values['Billing Payment Type'] ===
                      'Cash' && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="remoteRegister">
                              <NavLink
                                to={`/RemoteRegistration/${
                                  this.props.memberItem.id
                                }`}
                                className=" nav-link icon-wrapper remote"
                                activeClassName="active"
                                style={{ display: 'inline', color: 'green' }}
                              >
                                Remote Register
                              </NavLink>
                            </h2>
                            <span>
                              Convert the Cash payments to a recurring billing
                              type
                            </span>
                            <br />
                            <ol>
                              <li>
                                Set the program, price and start date, <br />then
                                send link to Member to complete the Registration
                                via SMS or Email
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {(this.props.memberItem.values['Status'] === 'Active' ||
                    this.props.memberItem.values['Status'] === 'Frozen' ||
                    this.props.memberItem.values['Status'] ===
                      'Pending Freeze') &&
                    this.props.memberItem.values['Non Paying'] !== 'YES' &&
                    this.props.memberItem.values['Billing Payment Type'] !==
                      'Cash' &&
                    !this.isPrimaryBiller() &&
                    !this.isDependantMember() &&
                    this.isSingleBiller() && (
                      <span className="cell">
                        <tr>
                          <td>
                            <h2 className="cancel">Cancel Member</h2>
                            <span>
                              To cancel this member, please follow below.
                            </span>
                            <br />
                            <ol>
                              <li>
                                Click{' '}
                                <NavLink
                                  to={`/categories/${
                                    this.props.billingCompany === 'PaySmart'
                                      ? 'billing-registration'
                                      : recordBillingCompany + '-billing'
                                  }/${
                                    this.props.billingCompany === 'PaySmart'
                                      ? 'member-cancellation'
                                      : recordBillingCompany +
                                        '-member-cancellation'
                                  }?id=${this.props.memberItem.id}`}
                                  kappSlug={'services'}
                                  className={'nav-link icon-wrapper'}
                                  activeClassName="active"
                                  disabled={
                                    !bamboraMigrated &&
                                    getAttributeValue(
                                      this.props.space,
                                      'Bambora Stripe Migration',
                                    ) === 'YES'
                                  }
                                  style={{
                                    display: 'inline',
                                    pointerEvents:
                                      !bamboraMigrated &&
                                      getAttributeValue(
                                        this.props.space,
                                        'Bambora Stripe Migration',
                                      ) === 'YES'
                                        ? 'none'
                                        : undefined,
                                  }}
                                >
                                  {' '}
                                  here{' '}
                                </NavLink>{' '}
                                to complete a Member Cancellation form.
                              </li>
                            </ol>
                          </td>
                        </tr>
                      </span>
                    )}
                  {this.props.memberItem.values['Status'] ===
                    'Pending Cancellation' && (
                    <span className="cell">
                      <tr>
                        <td>
                          <h2 className="cancel">Revoke Cancellation</h2>
                          <h4>Member</h4>
                          <span>
                            The member selected{' '}
                            <b>
                              {this.props.memberItem.values['First Name']}{' '}
                              {this.props.memberItem.values['Last Name']}
                            </b>{' '}
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <span>
                            If you wish to Revoke the current cancellation for
                            this member and ALL dependant members, please follow
                            below.
                          </span>
                          <br />
                          <ol>
                            <li>
                              Click{' '}
                              <NavLink
                                to={`/categories/${
                                  this.props.billingCompany === 'PaySmart'
                                    ? 'billing-registration'
                                    : this.props.billingCompany.toLowerCase() +
                                      '-billing'
                                }/${this.props.billingCompany.toLowerCase()}-revoke-cancellation?id=${
                                  this.props.memberItem.id
                                }`}
                                kappSlug={'services'}
                                className={'nav-link icon-wrapper'}
                                activeClassName="active"
                                style={{ display: 'inline' }}
                              >
                                {' '}
                                here{' '}
                              </NavLink>{' '}
                              to complete a Revoking Cancellation form.
                            </li>
                          </ol>
                        </td>
                      </tr>
                    </span>
                  )}
                  {this.props.memberItem.values['Status'] === 'Inactive' && (
                    <span className="cell">
                      <tr>
                        <td>
                          <h2 className="activate">Activate Member</h2>
                          <span>
                            To activate a Cancelled member, you must follow
                            below.
                          </span>
                          <br />
                          <ol>
                            <li>
                              Set this student's status to Active(Edit member
                              details).
                            </li>
                            <li>
                              Complete a {this.props.billingCompany} Member
                              Registration form.
                            </li>
                          </ol>
                        </td>
                      </tr>
                    </span>
                  )}
                </tbody>
              </form>
            </div>
          </ModalDialog>
        </ModalContainer>
      </div>
    );
  }
}

const enhance = compose(
  connect(
    mapStateToProps,
    mapDispatchToProps,
  ),
);
export const ChangeStatusModalContainer = enhance(ChangeStatusModal);
