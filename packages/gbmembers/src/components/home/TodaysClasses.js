import React, { Component } from 'react';
import moment from 'moment';
import ReactSpinner from 'react16-spinjs';
import { KappNavLink as NavLink } from 'common';
import { SubmissionSearch, searchSubmissions } from '@kineticdata/react';

// How often the counts refresh while the dashboard is open.
const REFRESH_MS = 60 * 1000;

/**
 * Every submission of a datastore form for one class date, page by page.
 * `index` must start with values[Class Date]: equality on the leading part of
 * a compound index is allowed.
 */
const allForDate = async (form, index, date) => {
  let all = [];
  let pageToken = null;
  do {
    let search = new SubmissionSearch(true)
      .includes(['values'])
      .index(index)
      .eq('values[Class Date]', date)
      .limit(1000);
    if (pageToken) {
      search = search.pageToken(pageToken);
    }
    const result = await searchSubmissions({
      get: true,
      datastore: true,
      form,
      search: search.build(),
    });
    if (result.serverError || result.error) {
      throw result.serverError || result.error;
    }
    all = all.concat(result.submissions || []);
    pageToken = result.nextPageToken;
  } while (pageToken);
  return all;
};

/**
 * Today's classes from the weekly timetable, earliest first, each with its
 * bookings and check-ins. A class is matched as the rest of GB Members
 * matches it: bookings by time and program, check-ins by time and title.
 * Times are stored as HH:mm.
 */
export const todaysClassRows = (schedules, bookings, attendances, now) => {
  const today = moment(now);
  return schedules
    .filter(schedule => moment(schedule.start).isSame(today, 'day'))
    .sort((a, b) => moment(a.start).valueOf() - moment(b.start).valueOf())
    .map(schedule => {
      const time = moment(schedule.start).format('HH:mm');
      const booked = bookings.filter(
        b =>
          b.values['Class Time'] === time &&
          b.values['Program'] === schedule.program &&
          b.values['Status'] === 'Booked',
      ).length;
      const checkedIn = attendances.filter(
        a =>
          a.values['Class Time'] === time &&
          (!a.values['Title'] || a.values['Title'] === schedule.title),
      ).length;
      const status = today.isBefore(schedule.start)
        ? 'upcoming'
        : today.isAfter(schedule.end)
          ? 'finished'
          : 'on now';
      return {
        id: schedule.id,
        title: schedule.title,
        program: schedule.program,
        start: schedule.start,
        end: schedule.end,
        max: Number(schedule.maxStudents) || null,
        booked,
        checkedIn,
        status,
      };
    });
};

/**
 * The Today's classes widget: what is on today, when, and how full it is --
 * booked against the class limit, and how many have checked in so far.
 */
export class TodaysClasses extends Component {
  state = { bookings: [], attendances: [], loading: true, error: null };

  componentDidMount() {
    // The timetable is shared with the rest of the portal; load it once.
    if (
      (!this.props.classSchedules || this.props.classSchedules.size === 0) &&
      !this.props.fetchingClassSchedules
    ) {
      this.props.fetchClassSchedules();
    }
    this.load();
    this.timer = setInterval(this.load, REFRESH_MS);
  }

  componentWillUnmount() {
    this.unmounted = true;
    clearInterval(this.timer);
  }

  load = async () => {
    const today = moment().format('YYYY-MM-DD');
    try {
      const [bookings, attendances] = await Promise.all([
        allForDate(
          'class-booking',
          'values[Class Date],values[Class Time],values[Program],values[Status]',
          today,
        ),
        allForDate('member-attendance', 'values[Class Date]', today),
      ]);
      if (!this.unmounted) {
        this.setState({ bookings, attendances, loading: false, error: null });
      }
    } catch (e) {
      if (!this.unmounted) {
        this.setState({
          loading: false,
          error: 'Could not load today’s bookings and check-ins.',
        });
      }
    }
  };

  render() {
    const schedules = this.props.classSchedules
      ? this.props.classSchedules.toArray()
      : [];
    const rows = todaysClassRows(
      schedules,
      this.state.bookings,
      this.state.attendances,
      new Date(),
    );

    return (
      <div className="dashboard-card">
        <div className="dashboard-card__header">
          <h4 className="dashboard-card__title">Today’s classes</h4>
          <NavLink to="/Attendance" className="btn btn-link btn-sm">
            Check-in
          </NavLink>
        </div>
        {this.state.error && (
          <div className="alert alert-warning py-1 mb-2">
            {this.state.error}
          </div>
        )}
        {(this.state.loading || this.props.fetchingClassSchedules) &&
        rows.length === 0 ? (
          <ReactSpinner />
        ) : rows.length === 0 ? (
          <p className="text-muted mb-0">No classes on the timetable today.</p>
        ) : (
          <table className="table table-sm mb-0 dashboard-classes">
            <thead>
              <tr>
                <th>Time</th>
                <th>Class</th>
                <th className="text-right">Booked</th>
                <th className="text-right">Checked in</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr
                  key={row.id}
                  className={`dashboard-classes__row--${row.status.replace(
                    ' ',
                    '-',
                  )}`}
                >
                  <td className="nowrap">
                    {moment(row.start).format('h:mm a')}
                    {row.status === 'on now' && (
                      <span className="badge badge-success ml-1">On now</span>
                    )}
                  </td>
                  <td>
                    {row.title}
                    {row.program &&
                      row.program !== row.title && (
                        <small className="text-muted d-block">
                          {row.program}
                        </small>
                      )}
                  </td>
                  <td className="text-right">
                    {row.booked}
                    {row.max ? ` / ${row.max}` : ''}
                  </td>
                  <td className="text-right">{row.checkedIn}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    );
  }
}
