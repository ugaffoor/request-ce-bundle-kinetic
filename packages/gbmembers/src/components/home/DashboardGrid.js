import React, { Component, PureComponent, Suspense } from 'react';
import ReactSpinner from 'react16-spinjs';
import { Responsive, WidthProvider } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { confirm } from '../helpers/Confirmation';
import {
  DASHBOARD_COLS,
  DASHBOARD_MARGIN,
  DASHBOARD_ROW_HEIGHT,
  DASHBOARD_WIDGETS,
  REPORT_WIDGET,
  rowsForHeight,
  savedLayoutOf,
  widgetTypeOf,
  withReport,
  withReportConfig,
  withWidget,
  withoutWidget,
} from './dashboardWidgets';

const Grid = WidthProvider(Responsive);

// Wide enough to arrange widgets side by side. Narrower than this they stack
// one per row, in the same order, and the dashboard cannot be edited.
const BREAKPOINTS = { lg: 768, xs: 0 };
const COLS = { lg: DASHBOARD_COLS, xs: 1 };

const minimumsOf = id => {
  const widget = DASHBOARD_WIDGETS.find(w => w.id === widgetTypeOf(id));
  return widget
    ? { minW: widget.layout.minW || 1, minH: widget.layout.minH || 1 }
    : {};
};

/**
 * Reports its content's height whenever it changes -- data arriving, a table
 * opening, the widget being made narrower and its content wrapping.
 */
class MeasuredHeight extends Component {
  componentDidMount() {
    this.report();
    if (window.ResizeObserver) {
      this.observer = new window.ResizeObserver(() => this.report());
      this.observer.observe(this.element);
    }
  }

  componentDidUpdate() {
    // Without ResizeObserver (very old browsers), at least after each render.
    if (!this.observer) {
      this.report();
    }
  }

  componentWillUnmount() {
    if (this.observer) {
      this.observer.disconnect();
    }
  }

  report() {
    if (this.element) {
      this.props.onHeight(this.element.offsetHeight);
    }
  }

  render() {
    return (
      // dashboard-widget__measure holds in floats (the Statistics tiles), so
      // their height is counted -- without it the widget came out too short
      // and the one below sat on top of it.
      <div
        className="dashboard-widget__measure"
        ref={element => (this.element = element)}
      >
        {this.props.children}
      </div>
    );
  }
}

/**
 * A widget's content. Pure, so it is drawn again only when the widget's data
 * changes (Home passes a new render function then) -- not when the dashboard
 * goes in or out of Customise, or a widget is moved or resized. Statistics and
 * the charts are slow to draw, and redrawing all of them made Customise slow
 * to open.
 */
class WidgetBody extends PureComponent {
  render() {
    // The layout item tells a small report which settings to show.
    return this.props.render(this.props.item);
  }
}

/**
 * The staff member's own dashboard: widgets on a 12-column grid that, after
 * pressing Customise, can be dragged by their title bar, made wider or
 * narrower, removed and added back -- and small reports added, each set up
 * with its own report, class or program, and period. Each is as tall as its content. A widget dropped anywhere snaps to the grid
 * and the rest close up beneath it. Every change goes to onChange at once, to
 * be saved on the person's profile -- there is no separate Save step.
 *
 * widgets: [{ id, title, render }] -- everything this person may have.
 * items: the layout to show, already checked (see usableDashboardLayout).
 */
export class DashboardGrid extends Component {
  // fitRows: the rows each widget's content needs, as last measured.
  // configuring: the small report whose settings are open -- its id, or 'new'
  // while one is being added.
  state = { editing: false, breakpoint: 'lg', fitRows: {}, configuring: null };

  // One callback per widget, so a widget's measurer is not handed a new one
  // on every render.
  fitCallbacks = {};
  pendingRows = {};

  fitted = id => {
    if (!this.fitCallbacks[id]) {
      this.fitCallbacks[id] = height =>
        this.queueRows(id, rowsForHeight(height));
    }
    return this.fitCallbacks[id];
  };

  // Heights that change together -- every widget gains a title bar when
  // Customise opens -- are applied in one update per frame, instead of one
  // full redraw of the dashboard per widget.
  queueRows(id, rows) {
    this.pendingRows[id] = rows;
    if (!this.frame) {
      this.frame = window.requestAnimationFrame(() => {
        this.frame = null;
        const pending = this.pendingRows;
        this.pendingRows = {};
        this.setState(
          state =>
            Object.keys(pending).some(
              key => state.fitRows[key] !== pending[key],
            )
              ? { fitRows: { ...state.fitRows, ...pending } }
              : null,
        );
      });
    }
  }

  componentWillUnmount() {
    if (this.frame) {
      window.cancelAnimationFrame(this.frame);
    }
  }

  // Every widget is as tall as its content, as the panels were on the fixed
  // dashboard, so only its width can be changed. Nothing scrolls inside a
  // widget: a scrolling widget caught the mouse wheel and made the page
  // stick while scrolling past it.
  gridItemOf = item => ({
    ...item,
    ...minimumsOf(item.i),
    h: this.state.fitRows[item.i] || item.h,
    minH: 1,
    resizeHandles: ['e'],
  });

  change(items) {
    const next = savedLayoutOf(items);
    // A click on a title bar without moving still reports a "drag".
    if (
      JSON.stringify(next) !== JSON.stringify(savedLayoutOf(this.props.items))
    ) {
      this.props.onChange(next);
    }
  }

  // The grid reports every widget's place after a drag or resize; only the
  // wide layout is ever edited, so that is the one kept. It knows nothing of
  // a small report's settings, so they are carried over -- without them the
  // report would be dropped.
  moved = layout =>
    this.change(
      layout.map(placed => {
        const item = this.props.items.find(i => i.i === placed.i);
        return item && item.config
          ? { ...placed, config: item.config }
          : placed;
      }),
    );

  add = id => {
    if (id === REPORT_WIDGET) {
      this.setState({ configuring: 'new' });
    } else if (id) {
      this.change(withWidget(this.props.items, id));
    }
  };

  saveReport = id => config => {
    this.change(
      id === 'new'
        ? withReport(this.props.items, config)
        : withReportConfig(this.props.items, id, config),
    );
    this.setState({ configuring: null });
  };

  closeReportForm = () => this.setState({ configuring: null });

  remove = id => this.change(withoutWidget(this.props.items, id));

  reset = async () => {
    const ok = await confirm(
      <span>
        Put the dashboard back to how it started? Widgets you removed come back
        and everything returns to its first place.
      </span>,
      'Reset dashboard',
      'Cancel',
    );
    if (ok) {
      this.props.onReset();
    }
  };

  renderToolbar(editable, editing, hidden, reports) {
    if (!editable) {
      return null;
    }
    if (!editing) {
      return (
        <div className="dashboard-toolbar">
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            onClick={() => this.setState({ editing: true })}
          >
            <i className="fa fa-th-large fa-fw" aria-hidden="true" /> Customise
            dashboard
          </button>
        </div>
      );
    }
    return (
      <div className="dashboard-toolbar dashboard-toolbar--editing">
        <span className="dashboard-toolbar__hint">
          Drag a widget by its title bar; make it wider or narrower from its
          right edge. Changes are saved as you go.
        </span>
        <select
          className="form-control form-control-sm dashboard-toolbar__add"
          aria-label="Add a widget"
          value=""
          disabled={hidden.length === 0 && !reports}
          onChange={e => this.add(e.target.value)}
        >
          <option value="">
            {hidden.length || reports
              ? 'Add a widget…'
              : 'All widgets are shown'}
          </option>
          {reports && <option value={REPORT_WIDGET}>Small report…</option>}
          {hidden.map(widget => (
            <option key={widget.id} value={widget.id}>
              {widget.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn btn-outline-secondary btn-sm"
          onClick={this.reset}
        >
          Reset to default
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => this.setState({ editing: false, configuring: null })}
        >
          Done
        </button>
      </div>
    );
  }

  render() {
    const { widgets, items } = this.props;
    const editable = this.state.breakpoint === 'lg';
    const editing = this.state.editing && editable;
    const widgetOf = item => widgets.find(w => w.id === widgetTypeOf(item.i));
    const shown = items.filter(widgetOf);
    // A small report can be added again and again, so it is never "shown".
    const hidden = widgets.filter(
      w => !w.multiple && !shown.some(item => item.i === w.id),
    );
    const reports = widgets.find(w => w.id === REPORT_WIDGET);

    return (
      <React.Fragment>
        {this.renderToolbar(editable, editing, hidden, reports)}
        {editing &&
          reports &&
          this.state.configuring === 'new' && (
            <div className="dashboard-report-new">
              <h6>New small report</h6>
              <Suspense fallback={<ReactSpinner />}>
                {reports.renderForm(
                  null,
                  this.saveReport('new'),
                  this.closeReportForm,
                )}
              </Suspense>
            </div>
          )}
        {shown.length === 0 && (
          <p className="dashboard-empty text-muted">
            Your dashboard is empty. Press Customise dashboard, then add a
            widget.
          </p>
        )}
        <Grid
          className={`dashboard-grid${
            editing ? ' dashboard-grid--editing' : ''
          }`}
          layouts={{
            lg: shown.map(this.gridItemOf),
          }}
          breakpoints={BREAKPOINTS}
          cols={COLS}
          rowHeight={DASHBOARD_ROW_HEIGHT}
          margin={DASHBOARD_MARGIN}
          compactType="vertical"
          isDraggable={editing}
          isResizable={editing}
          draggableHandle=".dashboard-widget__handle"
          // Positioned by top/left rather than transforms, so a pop-up table
          // inside one widget (the Statistics details) can open over the
          // widgets after it.
          useCSSTransforms={false}
          onBreakpointChange={breakpoint => this.setState({ breakpoint })}
          onDragStop={this.moved}
          onResizeStop={this.moved}
        >
          {shown.map(item => {
            const widget = widgetOf(item);
            const title = widget.titleOf ? widget.titleOf(item) : widget.title;
            const configuring = editing && this.state.configuring === item.i;
            return (
              <div key={item.i} className="dashboard-widget">
                <MeasuredHeight onHeight={this.fitted(item.i)}>
                  {editing && (
                    <div className="dashboard-widget__bar">
                      <span
                        className="dashboard-widget__handle"
                        title="Drag to move"
                      >
                        <i className="fa fa-arrows fa-fw" aria-hidden="true" />{' '}
                        {title}
                      </span>
                      {widget.renderForm && (
                        <button
                          type="button"
                          className="btn btn-link btn-sm dashboard-widget__settings"
                          aria-label={`Change ${title}`}
                          title="Change what this shows"
                          onClick={() =>
                            this.setState({
                              configuring: configuring ? null : item.i,
                            })
                          }
                        >
                          <i className="fa fa-cog" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        className="close"
                        aria-label={`Remove ${title}`}
                        title={`Remove ${title}`}
                        onClick={() => this.remove(item.i)}
                      >
                        <span aria-hidden="true">&times;</span>
                      </button>
                    </div>
                  )}
                  <div className="dashboard-widget__body">
                    {/* The widget's code arrives on first show. */}
                    <Suspense fallback={<ReactSpinner />}>
                      {configuring ? (
                        widget.renderForm(
                          item.config,
                          this.saveReport(item.i),
                          this.closeReportForm,
                        )
                      ) : (
                        <WidgetBody render={widget.render} item={item} />
                      )}
                    </Suspense>
                  </div>
                </MeasuredHeight>
              </div>
            );
          })}
        </Grid>
      </React.Fragment>
    );
  }
}
