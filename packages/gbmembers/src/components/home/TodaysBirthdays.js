import React from 'react';
import moment from 'moment';
import ReactSpinner from 'react16-spinjs';
import { KappNavLink as NavLink } from 'common';
import { isBirthday } from '../Member/MemberUtils';
import { ReactComponent as BirthdayIcon } from '../../images/birthdayPop.svg';

/**
 * Members with a birthday today, by name, with the age they turn -- the same
 * birthday rule the check-in screen uses for its birthday icon. Inactive
 * members are left out: they are no longer training.
 */
export const todaysBirthdays = (members, now) =>
  (members || [])
    .filter(
      member =>
        member.values['Status'] !== 'Inactive' && isBirthday(member, now),
    )
    .map(member => {
      const dob = moment(member.values['DOB'], 'YYYY-MM-DD');
      return {
        id: member.id,
        name: `${member.values['First Name'] || ''} ${member.values[
          'Last Name'
        ] || ''}`.trim(),
        turns: moment(now).year() - dob.year(),
        program: member.values['Ranking Program'] || '',
        status: member.values['Status'] || '',
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

/**
 * The Today's birthdays widget: who to wish a happy birthday, each a link to
 * their profile.
 */
export const TodaysBirthdays = ({ allMembers, memberInitialLoadComplete }) => {
  const people = todaysBirthdays(allMembers, new Date());
  return (
    <div className="dashboard-card">
      <div className="dashboard-card__header">
        <h4 className="dashboard-card__title">
          <BirthdayIcon className="icon icon-svg dashboard-birthdays__icon" />{' '}
          Today’s birthdays
        </h4>
        {people.length > 0 && (
          <span className="badge badge-primary badge-pill">
            {people.length}
          </span>
        )}
      </div>
      {!memberInitialLoadComplete && people.length === 0 ? (
        <ReactSpinner />
      ) : people.length === 0 ? (
        <p className="text-muted mb-0">No birthdays today.</p>
      ) : (
        <ul className="list-unstyled mb-0 dashboard-birthdays">
          {people.map(person => (
            <li key={person.id}>
              <NavLink to={`/Member/${person.id}`}>
                {person.name || 'Unnamed member'}
              </NavLink>{' '}
              <span className="text-muted">turns {person.turns}</span>
              {(person.program || person.status !== 'Active') && (
                <small className="text-muted d-block">
                  {[person.program, person.status !== 'Active' && person.status]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
