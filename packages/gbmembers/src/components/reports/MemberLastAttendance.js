import React, { Component } from 'react';
import ReactTable from 'react-table';
import { KappNavLink as NavLink } from 'common';
import moment from 'moment';
import ReactToPrint from 'react-to-print';
import { ReactComponent as PrinterIcon } from '../../images/Print.svg';

export class MemberLastAttendance extends Component {
  constructor(props) {
    super(props);
    let data = this.getData(this.props.allMembers, 2, true);
    let columns = this.getColumns();

    this.tableComponentRef = React.createRef();

    this.state = {
      data,
      columns,
      week: '2',
      onlyActive: true,
      showOnlyActiveHelp: false,
    };
  }

  UNSAFE_componentWillReceiveProps(nextProps) {}

  UNSAFE_componentWillMount() {}

  getData(allMembers, week, onlyActive) {
    if (!allMembers || allMembers.length <= 0) {
      return [];
    }
    let toWeek = moment().subtract(week, 'weeks');
    let members = allMembers.filter(member => {
      if (onlyActive) {
        if (member.values['Status'] !== 'Active') return false;
      } else {
        if (
          member.values['Status'] !== 'Active' &&
          member.values['Status'] !== 'Pending Freeze' &&
          member.values['Status'] !== 'Pending Cancellation'
        )
          return false;
      }
      let lastAttendance = moment(member.values['Last Attendance Date']);
      return lastAttendance.isBefore(toWeek) ? true : false;
    });
    const data = members
      .sort((a, b) => {
        let aDt = moment(a.values['Last Attendance Date']);
        let bDt = moment(b.values['Last Attendance Date']);
        if (aDt.isBefore(bDt)) {
          return -1;
        } else if (aDt.isAfter(bDt)) {
          return 1;
        }
        return 0;
      })
      .map(member => {
        return {
          name: member.values['First Name'] + ' ' + member.values['Last Name'],
          program: member.values['Ranking Program'],
          memberID: member.id,
          lastAttendance: member.values['Last Attendance Date'],
        };
      });
    return data;
  }

  downloadCSV() {
    const { data } = this.state;
    const headers = ['Name', 'Program', 'Last Attendance Date', 'Weeks Ago'];
    const rows = data.map(row => [
      row.name,
      row.program || '',
      row.lastAttendance ? moment(row.lastAttendance).format('YYYY-MM-DD') : '',
      row.lastAttendance
        ? moment().diff(moment(row.lastAttendance), 'weeks')
        : '',
    ]);
    const csv = [headers, ...rows]
      .map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `member-last-attendance-${this.state.week}week.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  getColumns(data) {
    const columns = [
      {
        accessor: 'name',
        Header: 'Name',
        width: 300,
        Cell: props => {
          return props.original.memberID === undefined ? (
            <div />
          ) : (
            <NavLink to={`/Member/${props.original.memberID}`} className="">
              {props.original.name}
            </NavLink>
          );
        },
      },
      {
        accessor: 'program',
        Header: 'Program',
        width: 300,
      },
      {
        accessor: 'lastAttendance',
        Header: 'Last Attendance Date',
        width: 300,
        Cell: props => {
          return moment(props.original.lastAttendance).format('Do MMM');
        },
      },
      {
        accessor: 'lastAttendance',
        Header: 'Weeks Ago',
        Cell: props => {
          return moment().diff(moment(props.original.lastAttendance), 'weeks');
        },
      },
    ];
    return columns;
  }

  render() {
    const { data, columns, onlyActive } = this.state;
    return (
      <span>
        <hr />
        <div
          className="page-header"
          style={{ textAlign: 'center', marginBottom: '3%' }}
        >
          <h6>Member Last Attendance</h6>
        </div>
        <div
          className="daysOut"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label htmlFor="days">Weeks Before</label>
            <select
              name="days"
              id="days"
              defaultValue={2}
              onChange={e => {
                let data = this.getData(
                  this.props.allMembers,
                  parseInt(e.target.value),
                  this.state.onlyActive,
                );
                this.setState({
                  week: e.target.value,
                  data: data,
                });
              }}
            >
              <option value="1">1 Week</option>
              <option value="2">2 Week</option>
              <option value="3">3 Week</option>
              <option value="4">4 Week</option>
              <option value="5">5 Week</option>
              <option value="6">6 Week</option>
              <option value="7">7 Week</option>
              <option value="8">8 Week</option>
            </select>
            <div className="droparrow" />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label htmlFor="onlyActive" style={{ marginBottom: 0 }}>
              Only Active
            </label>
            <input
              type="checkbox"
              id="onlyActive"
              checked={onlyActive}
              onChange={e => {
                const val = e.target.checked;
                const data = this.getData(
                  this.props.allMembers,
                  parseInt(this.state.week),
                  val,
                );
                this.setState({ onlyActive: val, data });
              }}
            />
            <span style={{ position: 'relative', display: 'inline-block' }}>
              <span
                style={{
                  cursor: 'pointer',
                  color: '#888',
                  fontSize: '14px',
                  fontWeight: 'bold',
                  border: '1px solid #aaa',
                  borderRadius: '50%',
                  width: '16px',
                  height: '16px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  userSelect: 'none',
                }}
                onMouseEnter={() => this.setState({ showOnlyActiveHelp: true })}
                onMouseLeave={() =>
                  this.setState({ showOnlyActiveHelp: false })
                }
              >
                i
              </span>
              {this.state.showOnlyActiveHelp && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: '24px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: '#333',
                    color: '#fff',
                    padding: '6px 10px',
                    borderRadius: '4px',
                    whiteSpace: 'nowrap',
                    fontSize: '12px',
                    zIndex: 100,
                    pointerEvents: 'none',
                  }}
                >
                  Unchecked shows Active, Pending Freeze and Pending
                  Cancellations
                </div>
              )}
            </span>
          </div>
        </div>
        <ReactToPrint
          trigger={() => <PrinterIcon className="icon icon-svg tablePrint" />}
          content={() => this.tableComponentRef.current}
          onBeforePrint={() => new Promise(r => setTimeout(r, 1000))}
        />
        <button
          className="btn btn-primary btn-sm"
          style={{ marginLeft: '8px' }}
          onClick={() => this.downloadCSV()}
        >
          Download CSV
        </button>
        <ReactTable
          ref={this.tableComponentRef}
          columns={columns}
          data={data}
          className="-striped -highlight"
          defaultPageSize={data.length > 0 ? data.length : 2}
          pageSize={data.length > 0 ? data.length : 2}
          showPagination={false}
        />
        <br />
      </span>
    );
  }
}
