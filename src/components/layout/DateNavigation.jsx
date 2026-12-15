import React from 'react';
import { shiftDateInputValue } from '../../services/sportsApi';
import { ChevronLeftIcon, ChevronRightIcon } from '../shared/Icons';

const DateNavigation = ({ selectedDate, todayDate, onSelectedDateChange }) => (
  <nav className="date-navigation" aria-label="Game date navigation">
    <button
      type="button"
      aria-label="Previous day"
      title="Previous day"
      onClick={() => onSelectedDateChange(shiftDateInputValue(selectedDate, -1))}
    >
      <ChevronLeftIcon size={16} />
    </button>
    <label className="date-navigation-picker">
      <span>Games on</span>
      <input
        type="date"
        aria-label="Select game date"
        value={selectedDate}
        onChange={event => {
          if (event.target.value) onSelectedDateChange(event.target.value);
        }}
      />
    </label>
    <button
      type="button"
      className="date-navigation-today"
      onClick={() => onSelectedDateChange(todayDate)}
      disabled={selectedDate === todayDate}
    >
      Today
    </button>
    <button
      type="button"
      aria-label="Next day"
      title="Next day"
      onClick={() => onSelectedDateChange(shiftDateInputValue(selectedDate, 1))}
    >
      <ChevronRightIcon size={16} />
    </button>
  </nav>
);

export default DateNavigation;
