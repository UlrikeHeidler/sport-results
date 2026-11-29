import React from 'react';
import { shiftDateInputValue } from '../../services/sportsApi';

const DateNavigation = ({ selectedDate, todayDate, onSelectedDateChange }) => (
  <nav className="date-navigation" aria-label="Game date navigation">
    <button
      type="button"
      aria-label="Previous day"
      onClick={() => onSelectedDateChange(shiftDateInputValue(selectedDate, -1))}
    >
      ‹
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
      onClick={() => onSelectedDateChange(todayDate)}
      disabled={selectedDate === todayDate}
    >
      Today
    </button>
    <button
      type="button"
      aria-label="Next day"
      onClick={() => onSelectedDateChange(shiftDateInputValue(selectedDate, 1))}
    >
      ›
    </button>
  </nav>
);

export default DateNavigation;
