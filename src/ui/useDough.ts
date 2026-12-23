import { useMemo, useState } from 'react';
import { calculateDough, STYLES, type DoughResult, type Leavening, type PizzaStyle, type UnitSystem } from '../engine';

/** The calculator's choices, shared by the Dough and Schedule tabs. */
export function useDough() {
  const [style, setStyleRaw] = useState<PizzaStyle>('ny');
  const [leavening, setLeaveningRaw] = useState<Leavening>('yeast');
  const [units, setUnits] = useState<UnitSystem>('metric');
  const [diameterCm, setDiameterCm] = useState(STYLES.ny.defaultDiameterCm);
  const [count, setCount] = useState(2);
  // null = use the style's default.
  const [hydration, setHydration] = useState<number | null>(null);
  const [coldFerment, setColdFerment] = useState(true);

  const result: DoughResult = useMemo(
    () =>
      calculateDough({
        style,
        leavening,
        diameterCm,
        count,
        hydrationPct: hydration ?? undefined,
        coldFerment,
      }),
    [style, leavening, diameterCm, count, hydration, coldFerment],
  );

  const setStyle = (s: PizzaStyle) => {
    setStyleRaw(s);
    setDiameterCm(STYLES[s].defaultDiameterCm);
    setHydration(null);
  };
  const setLeavening = (l: Leavening) => {
    setLeaveningRaw(l);
    setHydration(null);
  };

  /** e.g. "2 NY pizzas, sourdough, cold ferment". */
  const label = `${count} ${STYLES[style].name} ${count === 1 ? 'pizza' : 'pizzas'}, ${leavening}${coldFerment ? ', cold ferment' : ''}`;

  return {
    style,
    setStyle,
    leavening,
    setLeavening,
    units,
    setUnits,
    diameterCm,
    setDiameterCm,
    count,
    setCount,
    hydration,
    setHydration,
    coldFerment,
    setColdFerment,
    result,
    label,
  };
}

export type Dough = ReturnType<typeof useDough>;
