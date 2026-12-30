import React, { Component, Suspense } from 'react';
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
  rowsForHeight,
  savedLayoutOf,
  withWidget,
  withoutWidget,
} from './dashboardWidgets';

const Grid = WidthProvider(Responsive);

// Wide enough to arrange widgets side by side. Narrower than this they stack
// one per row, in the same order, and the dashboard cannot be edited.
const BREAKPOINTS = { lg: 768, xs: 0 };
const COLS = { lg: DASHBOARD_COLS, xs: 1 };

const minimumsOf = id => {
  const widget = DASHBOARD_WIDGETS.find(w => w.id === id);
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
 * The staff member's own dashboard: widgets on a 12-column grid that, after
 * pressing Customise, can be dragged by their title bar, made wider or
 * narrower, removed and added back. Each is as tall as its content. A widget dropped anywhere snaps to the grid
 * and the rest close up beneath it. Every change goes to onChange at once, to
 * be saved on the person's profile -- there is no separate Save step.
 *
 * widgets: [{ id, title, render }] -- everything this person may have.
 * items: the layout to show, already checked (see usableDashboardLayout).
 */
export class DashboardGrid extends Component {
  // fitRows: the rows each widget's content needs, as last measured.
  state = { editing: false, breakpoint: 'lg', fitRows: {} };

  fitted = id => height => {
    const rows = rowsForHeight(height);
    if (this.state.fitRows[id] !== rows) {
      this.setState(state => ({ fitRows: { ...state.fitRows, [id]: rows } }));
    }
  };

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
  // wide layout is ever edited, so that is the one kept.
  moved = layout => this.change(layout);

  add = id => {
    if (id) {
      this.change(withWidget(this.props.items, id));
    }
  };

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

  renderToolbar(editable, editing, hidden) {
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
          Drag a widget by its title bar, resize it from the bottom-right
          corner. Changes are saved as you go.
        </span>
        <select
          className="form-control form-control-sm dashboard-toolbar__add"
          aria-label="Add a widget"
          value=""
          disabled={hidden.length === 0}
          onChange={e => this.add(e.target.value)}
        >
          <option value="">
            {hidden.length ? 'Add a widget…' : 'All widgets are shown'}
          </option>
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
          onClick={() => this.setState({ editing: false })}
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
    const shown = items.filter(item => widgets.some(w => w.id === item.i));
    const hidden = widgets.filter(w => !shown.some(item => item.i === w.id));

    return (
      <React.Fragment>
        {this.renderToolbar(editable, editing, hidden)}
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
            const widget = widgets.find(w => w.id === item.i);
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
                        {widget.title}
                      </span>
                      <button
                        type="button"
                        className="close"
                        aria-label={`Remove ${widget.title}`}
                        title={`Remove ${widget.title}`}
                        onClick={() => this.remove(item.i)}
                      >
                        <span aria-hidden="true">&times;</span>
                      </button>
                    </div>
                  )}
                  <div className="dashboard-widget__body">
                    {/* The widget's code arrives on first show. */}
                    <Suspense fallback={<ReactSpinner />}>
                      {widget.render()}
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
