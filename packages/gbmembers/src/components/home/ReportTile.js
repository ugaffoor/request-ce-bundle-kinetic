import React, { Component } from 'react';
import ReactSpinner from 'react16-spinjs';
import { SubmissionSearch, searchSubmissions } from '@kineticdata/react';
import {
  REPORT_PERIODS,
  REPORT_TYPES,
  classOptions,
  cleanReportConfig,
  computeReport,
  programOptions,
  reportPeriod,
  reportPeriodRange,
  reportSubtitle,
  reportType,
} from './dashboardReports';

// Attendance is fetched per stretch of dates and shared: several report tiles
// for the same period make one request, reused for a minute.
const CACHE_MS = 60 * 1000;
const REFRESH_MS = 5 * 60 * 1000;
const attendanceCache = {};

const fetchAttendance = async (from, to) => {
  let all = [];
  let pageToken = null;
  do {
    let search = new SubmissionSearch(true)
      .includes(['values'])
      .index('values[Class Date]')
      .gteq('values[Class Date]', from)
      .lteq('values[Class Date]', to)
      .limit(1000);
    if (pageToken) {
      search = search.pageToken(pageToken);
    }
    const result = await searchSubmissions({
      get: true,
      datastore: true,
      form: 'member-attendance',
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

const attendanceBetween = (from, to) => {
  const key = `${from}|${to}`;
  const hit = attendanceCache[key];
  if (hit && Date.now() - hit.at < CACHE_MS) {
    return hit.promise;
  }
  const promise = fetchAttendance(from, to).catch(e => {
    delete attendanceCache[key];
    throw e;
  });
  attendanceCache[key] = { at: Date.now(), promise };
  return promise;
};

const schedulesOf = props =>
  props.classSchedules ? props.classSchedules.toArray() : [];

const loadSchedules = props => {
  if (
    (!props.classSchedules || props.classSchedules.size === 0) &&
    !props.fetchingClassSchedules
  ) {
    props.fetchClassSchedules();
  }
};

/**
 * A small report: one figure, what it is about, and how it compares with the
 * period before -- green up, red down.
 */
export class ReportTile extends Component {
  state = { attendances: null, error: null };

  componentDidMount() {
    if (reportType(this.props.config.type).target === 'class') {
      loadSchedules(this.props);
    }
    this.load();
    this.timer = setInterval(this.load, REFRESH_MS);
  }

  componentDidUpdate(prevProps) {
    // Compared by value: the layout hands over a fresh copy of the settings
    // whenever the dashboard redraws.
    if (
      JSON.stringify(prevProps.config) !== JSON.stringify(this.props.config)
    ) {
      this.setState({ attendances: null, error: null });
      this.load();
    }
  }

  componentWillUnmount() {
    this.unmounted = true;
    clearInterval(this.timer);
  }

  load = async () => {
    const config = this.props.config;
    if (!reportType(config.type).attendance) {
      return;
    }
    const range = reportPeriodRange(config.period, new Date());
    try {
      const attendances = await attendanceBetween(
        range.prevFrom.format('YYYY-MM-DD'),
        range.to.format('YYYY-MM-DD'),
      );
      if (
        !this.unmounted &&
        JSON.stringify(config) === JSON.stringify(this.props.config)
      ) {
        this.setState({ attendances, error: null });
      }
    } catch (e) {
      if (!this.unmounted) {
        this.setState({ error: 'Could not load attendance.' });
      }
    }
  };

  render() {
    const { config } = this.props;
    const type = reportType(config.type);
    const schedules = schedulesOf(this.props);
    const waiting =
      (type.attendance && !this.state.attendances && !this.state.error) ||
      (type.target === 'class' && schedules.length === 0) ||
      (!type.attendance &&
        type.value !== 'newLeads' &&
        !this.props.memberInitialLoadComplete);

    let body;
    if (this.state.error) {
      body = <p className="text-muted mb-0">{this.state.error}</p>;
    } else if (waiting) {
      body = (
        <div className="dashboard-report__loading">
          <ReactSpinner />
        </div>
      );
    } else {
      const result = computeReport(
        config,
        {
          members: this.props.allMembers,
          leads: this.props.allLeads,
          attendances: this.state.attendances,
          schedules,
        },
        new Date(),
      );
      if (result.missing) {
        body = <p className="text-muted mb-0">{result.missing}</p>;
      } else {
        const change =
          result.previous === null ? null : result.value - result.previous;
        body = (
          <React.Fragment>
            <div className="dashboard-report__value">{result.value}</div>
            {change !== null && (
              <div
                className={`dashboard-report__change${
                  change > 0 ? ' is-up' : change < 0 ? ' is-down' : ''
                }`}
              >
                {change > 0 ? '▲' : change < 0 ? '▼' : '='}{' '}
                {change === 0 ? 'same as' : Math.abs(change)}
                {change !== 0 &&
                  result.previous > 0 &&
                  ` (${Math.round(
                    (Math.abs(change) / result.previous) * 100,
                  )}%)`}{' '}
                {change !== 0 && 'vs '}
                {reportPeriod(config.period).compare}
              </div>
            )}
            {result.detail && (
              <div className="dashboard-report__detail">{result.detail}</div>
            )}
          </React.Fragment>
        );
      }
    }

    return (
      <div className="dashboard-report">
        <div className="dashboard-report__label">{type.label}</div>
        <div className="dashboard-report__about">
          {reportSubtitle(config, schedules)}
        </div>
        {body}
      </div>
    );
  }
}

/**
 * Choosing what a small report shows: the report, the class or program it is
 * for, and the period.
 */
export class ReportForm extends Component {
  state = {
    type: (this.props.config && this.props.config.type) || 'classAttendance',
    target: (this.props.config && this.props.config.target) || '',
    period: (this.props.config && this.props.config.period) || 'week',
  };

  componentDidMount() {
    loadSchedules(this.props);
  }

  render() {
    const type = reportType(this.state.type);
    const config = cleanReportConfig(this.state);
    const classes = classOptions(schedulesOf(this.props));
    const programs = programOptions(this.props.allMembers);
    const id = this.props.idPrefix || 'report';

    return (
      <div className="dashboard-report-form">
        <div className="form-group mb-2">
          <label htmlFor={`${id}-type`}>Report</label>
          <select
            id={`${id}-type`}
            className="form-control form-control-sm"
            value={this.state.type}
            onChange={e => this.setState({ type: e.target.value, target: '' })}
          >
            {REPORT_TYPES.map(t => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        {type.target === 'class' && (
          <div className="form-group mb-2">
            <label htmlFor={`${id}-class`}>Class</label>
            <select
              id={`${id}-class`}
              className="form-control form-control-sm"
              value={this.state.target}
              onChange={e => this.setState({ target: e.target.value })}
            >
              <option value="">
                {classes.length ? 'Choose a class…' : 'Loading the timetable…'}
              </option>
              {classes.map(c => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        )}
        {(type.target === 'program' || type.target === 'anyProgram') && (
          <div className="form-group mb-2">
            <label htmlFor={`${id}-program`}>Program</label>
            <select
              id={`${id}-program`}
              className="form-control form-control-sm"
              value={this.state.target}
              onChange={e => this.setState({ target: e.target.value })}
            >
              <option value="">
                {type.target === 'program'
                  ? 'Choose a program…'
                  : 'All programs'}
              </option>
              {programs.map(p => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        )}
        {!type.noPeriod && (
          <div className="form-group mb-2">
            <label htmlFor={`${id}-period`}>Period</label>
            <select
              id={`${id}-period`}
              className="form-control form-control-sm"
              value={this.state.period}
              onChange={e => this.setState({ period: e.target.value })}
            >
              {REPORT_PERIODS.map(p => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="dashboard-report-form__actions">
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            onClick={this.props.onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!config}
            onClick={() => this.props.onSave(config)}
          >
            {this.props.config ? 'Save' : 'Add report'}
          </button>
        </div>
      </div>
    );
  }
}
