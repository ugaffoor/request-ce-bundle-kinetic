import { Utils } from 'common';
import { getAttributeValue } from '../../lib/react-kinops-components/src/utils';
import { canUseConversations } from '../../lib/conversationAccess';
import { cleanReportConfig } from './dashboardReports';

// The dashboard grid: 12 columns, each row 20px tall with 10px between rows,
// so h rows make h * 30 - 10 pixels.
export const DASHBOARD_COLS = 12;
export const DASHBOARD_ROW_HEIGHT = 20;
export const DASHBOARD_MARGIN = [10, 10];

const franchisor = space => getAttributeValue(space, 'Franchisor') === 'YES';
const billingCompany = space => getAttributeValue(space, 'Billing Company');
const programManager = profile =>
  Utils.isMemberOf(profile, 'Role::Program Managers');
const usesPaySmart = space => billingCompany(space) === 'PaySmart';
const usesStripe = space =>
  billingCompany(space) === 'Stripe' ||
  getAttributeValue(space, 'Bambora Stripe Migration') === 'YES';

/**
 * Every widget the dashboard can show, in the order the default layout lays
 * them out. `available` is who may have it -- the same rules the fixed
 * dashboard used -- so a widget someone may not see is never offered to them,
 * and drops out of a saved layout if their role changes.
 *
 * `layout` is where it goes on a new dashboard: x and w in columns (of 12),
 * h in rows -- the height a widget starts at until its content is measured.
 * minW stops it being made too narrow to use. `optional`
 * widgets are left off a new dashboard and only offered under Add a widget.
 * A `multiple` widget can be added any number of times, each copy with its
 * own settings (see REPORT_WIDGET).
 */
export const DASHBOARD_WIDGETS = [
  {
    id: 'statistics',
    title: 'Statistics',
    available: ({ space }) => !franchisor(space),
    layout: { x: 0, w: 12, h: 26, minW: 6, minH: 8 },
  },
  {
    // Small report tiles: one figure each (see dashboardReports.js).
    id: 'report',
    title: 'Small report',
    optional: true,
    multiple: true,
    available: ({ space }) => !franchisor(space),
    layout: { x: 0, w: 3, h: 6, minW: 2, minH: 3 },
  },
  {
    id: 'todaysClasses',
    title: 'Today’s classes',
    optional: true,
    available: ({ space }) => !franchisor(space),
    layout: { x: 0, w: 6, h: 14, minW: 3, minH: 6 },
  },
  {
    id: 'birthdays',
    title: 'Today’s birthdays',
    optional: true,
    available: ({ space }) => !franchisor(space),
    layout: { x: 6, w: 6, h: 10, minW: 3, minH: 4 },
  },
  {
    id: 'activeOrphans',
    title: 'Active orphans',
    available: ({ space, profile }) =>
      !franchisor(space) &&
      billingCompany(space) === 'Bambora' &&
      (profile.username === 'unus@uniqconsulting.com.au' ||
        profile.username === 'software@graciebarra.com'),
    layout: { x: 0, w: 12, h: 16, minW: 4, minH: 6 },
  },
  {
    id: 'bamboraOverdues',
    title: 'Bambora overdues',
    available: ({ space, profile }) =>
      !franchisor(space) &&
      (billingCompany(space) === 'Bambora' ||
        (billingCompany(space) === 'Stripe' &&
          getAttributeValue(
            space,
            'Bambora Stripe Migration Show Bambora Overdues',
          ) === 'YES')) &&
      programManager(profile),
    layout: { x: 0, w: 12, h: 16, minW: 4, minH: 6 },
  },
  {
    id: 'paysmartOverdues',
    title: 'PaySmart overdues',
    optional: true,
    // As on the Reports page: PaySmart schools, program managers.
    available: ({ space, profile }) =>
      !franchisor(space) && usesPaySmart(space) && programManager(profile),
    layout: { x: 0, w: 12, h: 16, minW: 4, minH: 6 },
  },
  {
    id: 'stripeOverdues',
    title: 'Stripe overdues',
    available: ({ space, profile }) =>
      usesStripe(space) && programManager(profile),
    layout: { x: 0, w: 12, h: 16, minW: 4, minH: 6 },
  },
  {
    id: 'stripeDisputes',
    title: 'Stripe disputes',
    available: ({ space, profile }) =>
      usesStripe(space) && programManager(profile),
    layout: { x: 0, w: 12, h: 12, minW: 4, minH: 5 },
  },
  {
    id: 'programs',
    title: 'Programs',
    available: ({ space }) => !franchisor(space),
    layout: { x: 0, w: 6, h: 16, minW: 3, minH: 8 },
  },
  {
    id: 'attendancePerDay',
    title: 'Attendance per day',
    available: ({ space }) => !franchisor(space),
    layout: { x: 6, w: 6, h: 16, minW: 3, minH: 8 },
  },
  {
    id: 'demographics',
    title: 'Demographics',
    available: ({ space }) => !franchisor(space),
    layout: { x: 0, w: 6, h: 16, minW: 3, minH: 8 },
  },
  {
    id: 'leadsOrigin',
    title: 'Leads origin',
    available: ({ space }) => !franchisor(space),
    layout: { x: 6, w: 6, h: 16, minW: 3, minH: 8 },
  },
  {
    id: 'kids',
    title: 'Kids',
    optional: true,
    available: ({ space }) => !franchisor(space),
    layout: { x: 0, w: 6, h: 16, minW: 3, minH: 8 },
  },
  {
    // The recent message threads, as on the Send page: unread counts, the
    // needs-reply flag, New Message and View all. Only for schools on the BJJ
    // Members app, to staff with messages access -- the Send page's rule.
    id: 'messages',
    title: 'Messages',
    available: ({ space, profile }) => canUseConversations(profile, space),
    layout: { x: 0, w: 12, h: 15, minW: 4, minH: 8 },
  },
  {
    // The Pro Shop is for program managers (Header), so its takings are too.
    id: 'proShopSales',
    title: 'Pro Shop sales',
    optional: true,
    available: ({ space, profile }) =>
      !franchisor(space) && programManager(profile),
    layout: { x: 0, w: 6, h: 14, minW: 4, minH: 8 },
  },
  {
    id: 'finances',
    title: 'Finances',
    available: ({ profile }) => Utils.isMemberOf(profile, 'Billing'),
    layout: { x: 0, w: 12, h: 16, minW: 4, minH: 8 },
  },
  {
    // PaySmart's own payment charts (the payment data is PaySmart's format).
    id: 'processedPayments',
    title: 'Processed payments',
    optional: true,
    available: ({ space, profile }) =>
      !franchisor(space) &&
      usesPaySmart(space) &&
      Utils.isMemberOf(profile, 'Billing'),
    layout: { x: 0, w: 6, h: 16, minW: 4, minH: 8 },
  },
  {
    id: 'scheduledPayments',
    title: 'Scheduled payments',
    optional: true,
    available: ({ space, profile }) =>
      !franchisor(space) &&
      usesPaySmart(space) &&
      Utils.isMemberOf(profile, 'Billing'),
    layout: { x: 6, w: 6, h: 16, minW: 4, minH: 8 },
  },
];

/** The rows a widget needs to show this many pixels of content. */
export const rowsForHeight = px => {
  const gap = DASHBOARD_MARGIN[1];
  return Math.max(1, Math.ceil((px + gap) / (DASHBOARD_ROW_HEIGHT + gap)));
};

// A small report on the dashboard is "report-<something unique>", with its
// settings in the layout item's `config`.
export const REPORT_WIDGET = 'report';
const REPORT_PREFIX = REPORT_WIDGET + '-';

/** Which widget a layout item is: its id, or 'report' for a small report. */
export const widgetTypeOf = itemId =>
  String(itemId).startsWith(REPORT_PREFIX) ? REPORT_WIDGET : itemId;

const byId = id =>
  DASHBOARD_WIDGETS.find(widget => widget.id === widgetTypeOf(id));

const toItem = (widget, y) => ({
  i: widget.id,
  x: widget.layout.x,
  y,
  w: widget.layout.w,
  h: widget.layout.h,
});

/**
 * The dashboard someone gets before they change anything: every widget they
 * may see, laid out as the fixed dashboard was. Widgets sharing a row (two
 * half-width charts) take the same y; the grid packs everything upward.
 */
export const defaultDashboardLayout = availableIds => {
  const items = [];
  let y = 0;
  let rowEnd = 0;
  DASHBOARD_WIDGETS.filter(
    widget => !widget.optional && availableIds.includes(widget.id),
  ).forEach(widget => {
    if (widget.layout.x === 0) {
      y = rowEnd;
    }
    items.push(toItem(widget, y));
    rowEnd = Math.max(rowEnd, y + widget.layout.h);
  });
  return items;
};

const whole = (value, min, max) =>
  Math.min(max, Math.max(min, Math.round(Number(value) || 0)));

/**
 * A saved layout made safe to draw: only widgets that exist and this person
 * may see, each once, with whole-number positions kept on the grid and no
 * smaller than the widget allows. A layout that leaves nothing behind falls
 * back to the default, so nobody is left with an empty dashboard by accident.
 */
export const usableDashboardLayout = (saved, availableIds) => {
  if (!saved || !Array.isArray(saved.items)) {
    return defaultDashboardLayout(availableIds);
  }
  const seen = {};
  const items = saved.items
    .filter(item => {
      const keep =
        !!item &&
        availableIds.includes(widgetTypeOf(item.i)) &&
        !seen[item.i] &&
        // A small report must still have settings it can show.
        (widgetTypeOf(item.i) !== REPORT_WIDGET ||
          !!cleanReportConfig(item.config));
      if (keep) {
        seen[item.i] = true;
      }
      return keep;
    })
    .map(item => {
      const { minW = 1, minH = 1 } = byId(item.i).layout;
      const w = whole(item.w, minW, DASHBOARD_COLS);
      return {
        i: item.i,
        x: whole(item.x, 0, DASHBOARD_COLS - w),
        y: whole(item.y, 0, 10000),
        w,
        h: whole(item.h, minH, 200),
        ...(widgetTypeOf(item.i) === REPORT_WIDGET
          ? { config: cleanReportConfig(item.config) }
          : {}),
      };
    });
  return items.length || saved.items.length === 0
    ? items
    : defaultDashboardLayout(availableIds);
};

/** Adds a widget at the bottom, at its usual size. */
export const withWidget = (items, id) => {
  const widget = byId(id);
  if (!widget || items.some(item => item.i === id)) {
    return items;
  }
  const bottom = items.reduce((max, item) => Math.max(max, item.y + item.h), 0);
  return items.concat({ ...toItem(widget, bottom), x: 0 });
};

const bottomOf = items =>
  items.reduce((max, item) => Math.max(max, item.y + item.h), 0);

/** Adds a small report at the bottom, with these settings. */
export const withReport = (items, config, now = Date.now()) => {
  const clean = cleanReportConfig(config);
  if (!clean) {
    return items;
  }
  const { layout } = byId(REPORT_WIDGET);
  let id;
  do {
    id = REPORT_PREFIX + (now++).toString(36);
  } while (items.some(item => item.i === id));
  return items.concat({
    i: id,
    x: 0,
    y: bottomOf(items),
    w: layout.w,
    h: layout.h,
    config: clean,
  });
};

/** Changes what one small report shows. */
export const withReportConfig = (items, id, config) => {
  const clean = cleanReportConfig(config);
  return clean
    ? items.map(item => (item.i === id ? { ...item, config: clean } : item))
    : items;
};

/** Takes a widget off the dashboard; it can be added back from the list. */
export const withoutWidget = (items, id) => items.filter(item => item.i !== id);

/** Only what is worth saving from the grid's own layout objects. */
export const savedLayoutOf = items => ({
  items: items.map(
    ({ i, x, y, w, h, config }) =>
      config ? { i, x, y, w, h, config } : { i, x, y, w, h },
  ),
});
