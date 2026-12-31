import moment from 'moment';

// Small report widgets: one figure each, for one thing over one period --
// "Kids, Monday 4pm: 23 check-ins this week". Several can sit on a dashboard,
// each with its own settings (saved in the layout as the item's `config`).

export const REPORT_PERIODS = [
  { value: 'today', label: 'Today', compare: 'yesterday' },
  { value: 'week', label: 'This week', compare: 'this time last week' },
  { value: 'lastWeek', label: 'Last week', compare: 'the week before' },
  { value: 'month', label: 'This month', compare: 'this time last month' },
  { value: 'last30', label: 'Last 30 days', compare: 'the 30 days before' },
];

// `target`: what the report is about -- one class from the timetable, one
// program, or optionally one program ('anyProgram', blank for all).
// `attendance`: it counts check-ins, which are fetched for the period.
// `noPeriod`: a figure for now, with nothing to compare against.
export const REPORT_TYPES = [
  {
    value: 'classAttendance',
    label: 'Class attendance',
    target: 'class',
    attendance: true,
  },
  {
    value: 'programAttendance',
    label: 'Program attendance',
    target: 'program',
    attendance: true,
  },
  { value: 'allAttendance', label: 'All check-ins', attendance: true },
  {
    value: 'activeMembers',
    label: 'Active members',
    target: 'anyProgram',
    noPeriod: true,
  },
  { value: 'newMembers', label: 'New members', target: 'anyProgram' },
  { value: 'newLeads', label: 'New leads' },
];

export const reportType = value => REPORT_TYPES.find(t => t.value === value);
export const reportPeriod = value =>
  REPORT_PERIODS.find(p => p.value === value);

/**
 * A report's settings made safe: a known report and period, and the class or
 * program it needs. null when it cannot be shown.
 */
export const cleanReportConfig = config => {
  const type = config && reportType(config.type);
  if (!type) {
    return null;
  }
  const target = typeof config.target === 'string' ? config.target.trim() : '';
  if ((type.target === 'class' || type.target === 'program') && !target) {
    return null;
  }
  const period = type.noPeriod
    ? undefined
    : reportPeriod(config.period)
      ? config.period
      : 'week';
  return {
    type: type.value,
    ...(type.target ? { target } : {}),
    ...(period ? { period } : {}),
  };
};

/**
 * The dates a period covers, and the stretch it is compared with: the same
 * length of time just before it. "This week" and "This month" run to the end
 * of today and are compared with the same point of the week or month before.
 */
export const reportPeriodRange = (period, now) => {
  const today = moment(now);
  const end = today.clone().endOf('day');
  if (period === 'today') {
    const yesterday = today.clone().subtract(1, 'day');
    return {
      from: today.clone().startOf('day'),
      to: end,
      prevFrom: yesterday.clone().startOf('day'),
      prevTo: yesterday.clone().endOf('day'),
    };
  }
  if (period === 'week') {
    const from = today.clone().startOf('isoWeek');
    return {
      from,
      to: end,
      prevFrom: from.clone().subtract(1, 'week'),
      prevTo: end.clone().subtract(1, 'week'),
    };
  }
  if (period === 'lastWeek') {
    const from = today
      .clone()
      .startOf('isoWeek')
      .subtract(1, 'week');
    return {
      from,
      to: from.clone().endOf('isoWeek'),
      prevFrom: from.clone().subtract(1, 'week'),
      prevTo: from
        .clone()
        .subtract(1, 'week')
        .endOf('isoWeek'),
    };
  }
  if (period === 'month') {
    const from = today.clone().startOf('month');
    const prevFrom = from.clone().subtract(1, 'month');
    return {
      from,
      to: end,
      prevFrom,
      // The same day of last month -- or its last day, if it is shorter.
      prevTo: moment.min(
        prevFrom
          .clone()
          .add(today.date() - 1, 'days')
          .endOf('day'),
        prevFrom.clone().endOf('month'),
      ),
    };
  }
  // last30 (and anything unknown)
  const from = today
    .clone()
    .subtract(29, 'days')
    .startOf('day');
  return {
    from,
    to: end,
    prevFrom: from.clone().subtract(30, 'days'),
    prevTo: from
      .clone()
      .subtract(1, 'day')
      .endOf('day'),
  };
};

const between = (date, from, to) =>
  date.isValid() && !date.isBefore(from) && !date.isAfter(to);
const onDate = value => moment(value, 'YYYY-MM-DD');

/** A class from the timetable, as a person reads it: "Mon 4:00pm Kids". */
export const classLabel = schedule =>
  `${moment(schedule.start).format('ddd h:mma')} ${schedule.title}`;

/** The timetable's classes, Monday first, by time. */
export const classOptions = schedules =>
  (schedules || [])
    .slice()
    .sort((a, b) => {
      const day = s => moment(s.start).isoWeekday();
      const time = s => moment(s.start).format('HH:mm');
      return day(a) - day(b) || time(a).localeCompare(time(b));
    })
    .map(schedule => ({ value: schedule.id, label: classLabel(schedule) }));

/** The programs the school's members are in, by name. */
export const programOptions = members =>
  Array.from(
    new Set(
      (members || [])
        .map(member => member.values['Ranking Program'])
        .filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b));

/** What a report is about, for its tile: "Mon 4:00pm Kids · This week". */
export const reportSubtitle = (config, schedules) => {
  const type = reportType(config.type);
  let about = '';
  if (type.target === 'class') {
    const schedule = (schedules || []).find(s => s.id === config.target);
    about = schedule ? classLabel(schedule) : 'A removed class';
  } else if (type.target) {
    about = config.target || 'All programs';
  }
  const period = config.period ? reportPeriod(config.period).label : 'Now';
  return about ? `${about} · ${period}` : period;
};

// How many times a weekly class has run in a stretch, up to now.
const sessionsOf = (schedule, from, to, now) => {
  const weekday = moment(schedule.start).isoWeekday();
  const time = moment(schedule.start).format('HH:mm');
  let sessions = 0;
  for (
    let day = from.clone().startOf('day');
    !day.isAfter(to);
    day.add(1, 'day')
  ) {
    const start = moment(
      `${day.format('YYYY-MM-DD')} ${time}`,
      'YYYY-MM-DD HH:mm',
    );
    if (day.isoWeekday() === weekday && !start.isAfter(now)) {
      sessions += 1;
    }
  }
  return sessions;
};

/**
 * A report's figure for its period, the same figure for the period before
 * (null when there is nothing to compare), and a line of detail.
 * `data`: { members, leads, attendances, schedules }; attendances cover both
 * periods. `missing` says why there is no figure.
 */
export const computeReport = (config, data, now) => {
  const type = reportType(config.type);
  const members = data.members || [];
  if (type.noPeriod) {
    const active = members.filter(
      m =>
        m.values['Status'] === 'Active' &&
        (!config.target || m.values['Ranking Program'] === config.target),
    );
    return { value: active.length, previous: null, detail: null };
  }

  const range = reportPeriodRange(config.period, now);
  const count = (list, dateOf) => ({
    value: list.filter(x => between(dateOf(x), range.from, range.to)).length,
    previous: list.filter(x => between(dateOf(x), range.prevFrom, range.prevTo))
      .length,
  });

  if (type.value === 'newMembers') {
    const joined = members.filter(
      m => !config.target || m.values['Ranking Program'] === config.target,
    );
    return {
      ...count(joined, m => onDate(m.values['Date Joined'])),
      detail: null,
    };
  }
  if (type.value === 'newLeads') {
    return {
      ...count(data.leads || [], l => moment(l.createdAt)),
      detail: null,
    };
  }

  // Attendance reports.
  const attendances = data.attendances || [];
  const classDate = a => onDate(a.values['Class Date']);
  if (type.value === 'classAttendance') {
    const schedule = (data.schedules || []).find(s => s.id === config.target);
    if (!schedule) {
      return { missing: 'That class is no longer on the timetable.' };
    }
    const weekday = moment(schedule.start).isoWeekday();
    const time = moment(schedule.start).format('HH:mm');
    const ofClass = attendances.filter(
      a =>
        a.values['Class Time'] === time &&
        classDate(a).isoWeekday() === weekday &&
        (!a.values['Title'] || a.values['Title'] === schedule.title),
    );
    const result = count(ofClass, classDate);
    const sessions = sessionsOf(schedule, range.from, range.to, moment(now));
    return {
      ...result,
      detail:
        sessions > 0
          ? `${sessions} ${sessions === 1 ? 'class' : 'classes'} · ${Math.round(
              result.value / sessions,
            )} on average`
          : 'Not run yet this period',
    };
  }
  const chosen =
    type.value === 'programAttendance'
      ? attendances.filter(a => a.values['Ranking Program'] === config.target)
      : attendances;
  return { ...count(chosen, classDate), detail: null };
};
