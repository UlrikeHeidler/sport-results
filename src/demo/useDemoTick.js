import { useEffect, useState } from 'react';

/** Re-renders on every clock change and twice a second, so status lines follow the game. */
export const useDemoTick = demo => {
  const [, setTick] = useState(0);
  useEffect(() => {
    const rerender = () => setTick(value => value + 1);
    const interval = setInterval(rerender, 500);
    const unsubscribe = demo.subscribe(rerender);
    return () => {
      clearInterval(interval);
      unsubscribe();
    };
  }, [demo]);
};
