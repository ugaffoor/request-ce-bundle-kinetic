import React, { Component } from 'react';
import moment from 'moment';
import ReactSpinner from 'react16-spinjs';
import { KappNavLink as NavLink } from 'common';
import { SubmissionSearch, searchSubmissions } from '@kineticdata/react';

const PERIODS = [
  { value: 'today', label: 'Today', from: () => moment().startOf('day') },
  {
    value: 'week',
    label: 'This week',
    from: () => moment().startOf('isoWeek'),
  },
  {
    value: 'month',
    label: 'This month',
    from: () => moment().startOf('month'),
  },
];

const DATE_FIELD = 'values[Date time processed]';
// The same shape the Pro Shop writes and its Orders report searches.
const stamp = date => date.format('YYYY-MM-DD[T]HH:mm:ssZ');

const ordersBetween = async (from, to) => {
  let all = [];
  let pageToken = null;
  do {
    let search = new SubmissionSearch(true)
      .includes(['values'])
      .index(DATE_FIELD)
      .gteq(DATE_FIELD, stamp(from))
      .lteq(DATE_FIELD, stamp(to))
      .limit(1000);
    if (pageToken) {
      search = search.pageToken(pageToken);
    }
    const result = await searchSubmissions({
      get: true,
      datastore: true,
      form: 'pos-order',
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

const productsOf = order => {
  try {
    const checkout = JSON.parse(order.values['POS Checkout JSON']);
    const products = checkout['Checkout Items'].products;
    return Array.isArray(products) ? products : [];
  } catch (e) {
    return [];
  }
};

/**
 * Pro Shop sales for a period, from its pos-order submissions: what was taken
 * (orders still "Ordered"; anything else has been refunded), how many orders
 * and refunds, the best sellers by quantity, and the latest sales.
 */
export const summariseOrders = orders => {
  const sold = orders.filter(o => o.values['Status'] === 'Ordered');
  const total = sold.reduce(
    (sum, o) => sum + (Number.parseFloat(o.values['Total']) || 0),
    0,
  );
  const byProduct = {};
  sold.forEach(order =>
    productsOf(order).forEach(product => {
      const name = product.name || 'Unnamed item';
      byProduct[name] =
        (byProduct[name] || 0) + (Number(product.quantity) || 1);
    }),
  );
  const topProducts = Object.keys(byProduct)
    .map(name => ({ name, quantity: byProduct[name] }))
    .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name))
    .slice(0, 5);
  const latest = sold
    .slice()
    .sort((a, b) =>
      String(b.values['Date time processed']).localeCompare(
        String(a.values['Date time processed']),
      ),
    )
    .slice(0, 5)
    .map(o => ({
      id: o.id,
      when: o.values['Date time processed'],
      name: o.values['Person Name'] || 'Walk-in',
      total: Number.parseFloat(o.values['Total']) || 0,
    }));
  return {
    total,
    orders: sold.length,
    refunds: orders.length - sold.length,
    average: sold.length ? total / sold.length : 0,
    topProducts,
    latest,
  };
};

const money = (amount, currency, locale) => {
  try {
    return new Intl.NumberFormat(locale || undefined, {
      style: 'currency',
      currency: currency || 'USD',
    }).format(amount);
  } catch (e) {
    return amount.toFixed(2);
  }
};

/**
 * The Pro Shop sales widget: takings for today, this week or this month,
 * with the best sellers and the latest sales.
 */
export class ProShopSales extends Component {
  state = { period: 'today', orders: [], loading: true, error: null };

  componentDidMount() {
    this.load(this.state.period);
  }

  componentWillUnmount() {
    this.unmounted = true;
  }

  load = async period => {
    const choice = PERIODS.find(p => p.value === period) || PERIODS[0];
    this.setState({ period, loading: true, error: null });
    try {
      const orders = await ordersBetween(choice.from(), moment().endOf('day'));
      // Ignore a slower answer for a period that is no longer chosen.
      if (!this.unmounted && this.state.period === period) {
        this.setState({ orders, loading: false });
      }
    } catch (e) {
      if (!this.unmounted && this.state.period === period) {
        this.setState({
          loading: false,
          error: 'Could not load Pro Shop sales.',
        });
      }
    }
  };

  render() {
    const { currency, locale } = this.props;
    const summary = summariseOrders(this.state.orders);
    const format = amount => money(amount, currency, locale);

    return (
      <div className="dashboard-card">
        <div className="dashboard-card__header">
          <h4 className="dashboard-card__title">Pro Shop sales</h4>
          <select
            className="form-control form-control-sm dashboard-card__select"
            aria-label="Period"
            value={this.state.period}
            onChange={e => this.load(e.target.value)}
          >
            {PERIODS.map(p => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <NavLink to="/ProShop" className="btn btn-link btn-sm">
            Open Pro Shop
          </NavLink>
        </div>
        {this.state.error ? (
          <div className="alert alert-warning py-1 mb-0">
            {this.state.error}
          </div>
        ) : this.state.loading ? (
          <ReactSpinner />
        ) : (
          <React.Fragment>
            <div className="dashboard-sales__totals">
              <div>
                <div className="dashboard-sales__value">
                  {format(summary.total)}
                </div>
                <small className="text-muted">Sales</small>
              </div>
              <div>
                <div className="dashboard-sales__value">{summary.orders}</div>
                <small className="text-muted">Orders</small>
              </div>
              <div>
                <div className="dashboard-sales__value">
                  {format(summary.average)}
                </div>
                <small className="text-muted">Average order</small>
              </div>
              <div>
                <div className="dashboard-sales__value">{summary.refunds}</div>
                <small className="text-muted">Refunded</small>
              </div>
            </div>
            {summary.orders === 0 ? (
              <p className="text-muted mb-0">No sales in this period.</p>
            ) : (
              <div className="dashboard-sales__lists">
                <div>
                  <h6>Best sellers</h6>
                  <ol className="pl-3 mb-0">
                    {summary.topProducts.map(p => (
                      <li key={p.name}>
                        {p.name}{' '}
                        <span className="text-muted">× {p.quantity}</span>
                      </li>
                    ))}
                  </ol>
                </div>
                <div>
                  <h6>Latest sales</h6>
                  <ul className="list-unstyled mb-0">
                    {summary.latest.map(o => (
                      <li key={o.id}>
                        <span className="text-muted">
                          {moment(o.when, 'YYYY-MM-DDTHH:mm:ssZ').format(
                            this.state.period === 'today'
                              ? 'h:mm a'
                              : 'D MMM, h:mm a',
                          )}
                        </span>{' '}
                        {o.name} &mdash; {format(o.total)}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </React.Fragment>
        )}
      </div>
    );
  }
}
