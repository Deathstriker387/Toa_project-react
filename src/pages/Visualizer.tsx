import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, SkipForward, SkipBack } from 'lucide-react';

// ===== TYPES =====
interface State {
  id: string;
  isInitial: boolean;
  isFinal: boolean;
  isDead?: boolean;
  x?: number;
  y?: number;
}

interface Transition {
  from: string;
  to: string;
  symbol: string;
  isEpsilon?: boolean;
}

interface Automaton {
  states: State[];
  transitions: Transition[];
  alphabet: string[];
  initialState: string;
  finalStates: string[];
}

interface SimulationStep {
  currentState: string;
  input: string;
  remainingInput: string;
  action: string;
}

interface MinimizationPair {
  state1: string;
  state2: string;
  marked: boolean;
  reason?: string;
}

// ===== THOMPSON'S CONSTRUCTION =====
let stateCounter = 0;

function createState(isInitial = false, isFinal = false, isDead = false): State {
  return {
    id: `q${stateCounter++}`,
    isInitial,
    isFinal,
    isDead,
  };
}

function resetStateCounter() {
  stateCounter = 0;
}

function constructNFA(): Automaton {
  resetStateCounter();

  // Helper fragment type
  type Fragment = {
    start: State;
    end: State;
    states: State[];
    transitions: Transition[];
  };

  // Helpers to create fragments
  function makeSymbol(sym: string): Fragment {
    const s = createState(false, false);
    const e = createState(false, false);
    return {
      start: s,
      end: e,
      states: [s, e],
      transitions: [{ from: s.id, to: e.id, symbol: sym }],
    };
  }

  function makeEpsilon(from: string, to: string): Transition {
    return { from, to, symbol: "ε", isEpsilon: true };
  }

  function concatFrag(f1: Fragment, f2: Fragment): Fragment {
    const trans = [...f1.transitions, ...f2.transitions, makeEpsilon(f1.end.id, f2.start.id)];
    const states = [...f1.states, ...f2.states];
    return { start: f1.start, end: f2.end, states, transitions: trans };
  }

  function alternateFrags(frags: Fragment[]): Fragment {
    const s = createState(false, false);
    const e = createState(false, false);
    const states: State[] = [s, e];
    const transitions: Transition[] = [];

    for (const f of frags) {
      transitions.push(makeEpsilon(s.id, f.start.id));
      transitions.push(makeEpsilon(f.end.id, e.id));
      // gather fragment internals
      for (const st of f.states) states.push(st);
      for (const tr of f.transitions) transitions.push(tr);
    }

    return { start: s, end: e, states, transitions };
  }

  function kleene(frag: Fragment): Fragment {
    const s = createState(false, false);
    const e = createState(false, false);
    const states: State[] = [s, e, ...frag.states];
    const transitions: Transition[] = [
      makeEpsilon(s.id, frag.start.id),
      makeEpsilon(s.id, e.id),
      ...frag.transitions,
      makeEpsilon(frag.end.id, frag.start.id),
      makeEpsilon(frag.end.id, e.id),
    ];
    return { start: s, end: e, states, transitions };
  }

  // one-or-more for a single symbol (implemented as sym concat sym*)
  function oneOrMoreSymbol(sym: string): Fragment {
    const first = makeSymbol(sym);
    const star = kleene(makeSymbol(sym));
    return concatFrag(first, star);
  }

  // Build R1 = a + ab*b + ba*a
  const opt1 = makeSymbol("a"); // "a"

  // "ab*b" interpreted as a b+ => a (b+)
  const a_part = makeSymbol("a");
  const b_plus = oneOrMoreSymbol("b");
  const opt2 = concatFrag(a_part, b_plus); // "a b+"

  // "ba*a" interpreted as b a+ => b (a+)
  const b_part = makeSymbol("b");
  const a_plus = oneOrMoreSymbol("a");
  const opt3 = concatFrag(b_part, a_plus); // "b a+"

  const R1_alt = alternateFrags([opt1, opt2, opt3]); // (a + ab*b + ba*a)
  const R1_star = kleene(R1_alt); // ( ... )*

  // Build R2 = cb + bc*
  const c_b = concatFrag(makeSymbol("c"), makeSymbol("b")); // "c b"
  const b_cstar = concatFrag(makeSymbol("b"), kleene(makeSymbol("c"))); // "b c*"
  const R2_alt = alternateFrags([c_b, b_cstar]); // (cb + bc*)

  // Final trailing "a"
  const finalA = makeSymbol("a");

  // Concatenate: (R1)*  .  (R2)  .  a
  const part1 = concatFrag(R1_star, R2_alt);
  const whole = concatFrag(part1, finalA);

  // Collect all states & transitions (fragments already combined)
  // but some helper functions may have duplicated state objects in arrays; ensure unique by id
  const stateMap = new Map<string, State>();
  const transitions: Transition[] = [];

  for (const st of whole.states) {
    if (!stateMap.has(st.id)) stateMap.set(st.id, st);
  }
  for (const tr of whole.transitions) {
    transitions.push(tr);
  }

  const states = Array.from(stateMap.values());

  // Mark initial and final
  // Ensure only the global start is initial and the global end is final
  states.forEach((s) => { s.isInitial = false; s.isFinal = false; });
  const initialStateId = whole.start.id;
  const finalStateId = whole.end.id;
  const initState = states.find(s => s.id === initialStateId)!;
  const finState = states.find(s => s.id === finalStateId)!;
  if (initState) initState.isInitial = true;
  if (finState) finState.isFinal = true;

  return {
    states,
    transitions,
    alphabet: ["a", "b", "c"],
    initialState: initialStateId,
    finalStates: [finalStateId],
  };
}


function epsilonClosure(states: Set<string>, nfa: Automaton): Set<string> {
  const closure = new Set(states);
  const stack = Array.from(states);

  while (stack.length > 0) {
    const current = stack.pop()!;
    const epsilonTransitions = nfa.transitions.filter(
      (t) => t.from === current && t.isEpsilon
    );

    for (const trans of epsilonTransitions) {
      if (!closure.has(trans.to)) {
        closure.add(trans.to);
        stack.push(trans.to);
      }
    }
  }

  return closure;
}

function move(states: Set<string>, symbol: string, nfa: Automaton): Set<string> {
  const result = new Set<string>();
  
  for (const state of states) {
    const transitions = nfa.transitions.filter(
      (t) => t.from === state && t.symbol === symbol && !t.isEpsilon
    );
    
    for (const trans of transitions) {
      result.add(trans.to);
    }
  }
  
  return result;
}

// ===== SUBSET CONSTRUCTION =====
function setToString(set: Set<string>): string {
  return Array.from(set).sort().join(",");
}

function stringToSet(str: string): Set<string> {
  return new Set(str.split(",").filter((s) => s));
}

function subsetConstruction(nfa: Automaton): Automaton {
  const dfaStates: State[] = [];
  const dfaTransitions: Transition[] = [];
  const stateMap = new Map<string, string>();

  const initialClosure = epsilonClosure(new Set([nfa.initialState]), nfa);
  const initialStateKey = setToString(initialClosure);
  
  let dfaStateCounter = 0;
  const initialDFAState = `D${dfaStateCounter++}`;
  stateMap.set(initialStateKey, initialDFAState);
  
  const isFinal = Array.from(initialClosure).some((s) =>
    nfa.finalStates.includes(s)
  );
  
  dfaStates.push({
    id: initialDFAState,
    isInitial: true,
    isFinal,
  });

  const unmarked: string[] = [initialStateKey];
  const marked = new Set<string>();

  // Add dead state
  const deadState = `D${dfaStateCounter++}`;
  dfaStates.push({
    id: deadState,
    isInitial: false,
    isFinal: false,
    isDead: true,
  });

  // Dead state loops to itself on all symbols
  for (const symbol of nfa.alphabet) {
    dfaTransitions.push({
      from: deadState,
      to: deadState,
      symbol,
    });
  }

  while (unmarked.length > 0) {
    const currentKey = unmarked.pop()!;
    marked.add(currentKey);
    const currentStates = stringToSet(currentKey);
    const currentDFAState = stateMap.get(currentKey)!;

    for (const symbol of nfa.alphabet) {
      const moveStates = move(currentStates, symbol, nfa);
      const closure = epsilonClosure(moveStates, nfa);
      
      const nextKey = setToString(closure);
      
      if (closure.size === 0) {
        // No valid transition - go to dead state
        dfaTransitions.push({
          from: currentDFAState,
          to: deadState,
          symbol,
        });
        continue;
      }
      
      if (!stateMap.has(nextKey)) {
        const newDFAState = `D${dfaStateCounter++}`;
        stateMap.set(nextKey, newDFAState);
        
        const isNextFinal = Array.from(closure).some((s) =>
          nfa.finalStates.includes(s)
        );
        
        dfaStates.push({
          id: newDFAState,
          isInitial: false,
          isFinal: isNextFinal,
        });
        
        if (!marked.has(nextKey)) {
          unmarked.push(nextKey);
        }
      }

      const nextDFAState = stateMap.get(nextKey)!;
      dfaTransitions.push({
        from: currentDFAState,
        to: nextDFAState,
        symbol,
      });
    }
  }

  return {
    states: dfaStates,
    transitions: dfaTransitions,
    alphabet: nfa.alphabet,
    initialState: initialDFAState,
    finalStates: dfaStates.filter((s) => s.isFinal).map((s) => s.id),
  };
}

// ===== MINIMIZATION =====
function getNextState(state: string, symbol: string, dfa: Automaton): string | null {
  const trans = dfa.transitions.find((t) => t.from === state && t.symbol === symbol);
  return trans ? trans.to : null;
}

function minimizeDFA(dfa: Automaton): {
  minimizedDFA: Automaton;
  fillingTable: MinimizationPair[][];
} {
  const states = dfa.states.map((s) => s.id);
  const n = states.length;
  
  const table: MinimizationPair[][] = [];
  for (let i = 0; i < n; i++) {
    table[i] = [];
    for (let j = 0; j < i; j++) {
      table[i][j] = {
        state1: states[i],
        state2: states[j],
        marked: false,
      };
    }
  }

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) {
      const isFinal1 = dfa.finalStates.includes(states[i]);
      const isFinal2 = dfa.finalStates.includes(states[j]);
      
      if (isFinal1 !== isFinal2) {
        table[i][j].marked = true;
        table[i][j].reason = "One final, one non-final";
      }
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < i; j++) {
        if (table[i][j].marked) continue;

        for (const symbol of dfa.alphabet) {
          const next1 = getNextState(states[i], symbol, dfa);
          const next2 = getNextState(states[j], symbol, dfa);
          
          if ((next1 && !next2) || (!next1 && next2)) {
            table[i][j].marked = true;
            table[i][j].reason = `Only one state has transition on '${symbol}'`;
            changed = true;
            break;
          }
          
          if (next1 && next2 && next1 !== next2) {
            const idx1 = states.indexOf(next1);
            const idx2 = states.indexOf(next2);
            
            const [larger, smaller] = idx1 > idx2 ? [idx1, idx2] : [idx2, idx1];
            
            if (table[larger][smaller].marked) {
              table[i][j].marked = true;
              table[i][j].reason = `Transition on '${symbol}' leads to distinguishable states`;
              changed = true;
              break;
            }
          }
        }
      }
    }
  }

  const equivalenceClasses = new Map<string, Set<string>>();
  const processed = new Set<string>();

  for (const state of states) {
    if (processed.has(state)) continue;

    const eqClass = new Set<string>([state]);
    processed.add(state);

    const idx1 = states.indexOf(state);
    
    for (let j = 0; j < n; j++) {
      if (j === idx1 || processed.has(states[j])) continue;
      
      const [larger, smaller] = idx1 > j ? [idx1, j] : [j, idx1];
      
      if (!table[larger][smaller].marked) {
        eqClass.add(states[j]);
        processed.add(states[j]);
      }
    }

    const representative = Array.from(eqClass).sort()[0];
    equivalenceClasses.set(representative, eqClass);
  }

  const minimizedStates: State[] = [];
  const minimizedTransitions: Transition[] = [];
  const stateMapping = new Map<string, string>();

  for (const [rep, eqClass] of equivalenceClasses) {
    for (const state of eqClass) {
      stateMapping.set(state, rep);
    }
  }

  for (const [rep, eqClass] of equivalenceClasses) {
    const originalState = dfa.states.find(s => s.id === rep);
    minimizedStates.push({
      id: rep,
      isInitial: eqClass.has(dfa.initialState),
      isFinal: Array.from(eqClass).some((s) => dfa.finalStates.includes(s)),
      isDead: originalState?.isDead || false,
    });
  }

  const transitionMap = new Map<string, string>();
  
  for (const trans of dfa.transitions) {
    const newFrom = stateMapping.get(trans.from)!;
    const newTo = stateMapping.get(trans.to)!;
    const key = `${newFrom}-${trans.symbol}`;
    
    if (!transitionMap.has(key)) {
      transitionMap.set(key, newTo);
      minimizedTransitions.push({
        from: newFrom,
        to: newTo,
        symbol: trans.symbol,
      });
    }
  }

  const minimizedDFA = {
    states: minimizedStates,
    transitions: minimizedTransitions,
    alphabet: dfa.alphabet,
    initialState: stateMapping.get(dfa.initialState)!,
    finalStates: minimizedStates.filter((s) => s.isFinal).map((s) => s.id),
  };

  return {
    minimizedDFA,
    fillingTable: table,
  };
}

// ===== SIMULATION =====
function simulateNFA(input: string, nfa: Automaton): {
  accepted: boolean;
  steps: SimulationStep[];
} {
  const steps: SimulationStep[] = [];
  let currentStates = epsilonClosure(new Set([nfa.initialState]), nfa);
  
  steps.push({
    currentState: Array.from(currentStates).join(","),
    input: "",
    remainingInput: input,
    action: "Initial state with ε-closure",
  });

  for (let i = 0; i < input.length; i++) {
    const symbol = input[i];
    const moveStates = move(currentStates, symbol, nfa);
    currentStates = epsilonClosure(moveStates, nfa);
    
    if (currentStates.size === 0) {
      steps.push({
        currentState: "∅",
        input: symbol,
        remainingInput: input.slice(i + 1),
        action: "No valid transition - REJECTED",
      });
      return { accepted: false, steps };
    }
    
    steps.push({
      currentState: Array.from(currentStates).join(","),
      input: symbol,
      remainingInput: input.slice(i + 1),
      action: `Read '${symbol}', moved to new state(s) with ε-closure`,
    });
  }

  const accepted = Array.from(currentStates).some((s) => nfa.finalStates.includes(s));
  
  steps.push({
    currentState: Array.from(currentStates).join(","),
    input: "",
    remainingInput: "",
    action: accepted ? "String ACCEPTED - in final state" : "String REJECTED - not in final state",
  });

  return { accepted, steps };
}

function simulateDFA(input: string, dfa: Automaton): {
  accepted: boolean;
  steps: SimulationStep[];
} {
  const steps: SimulationStep[] = [];
  let currentState = dfa.initialState;
  
  steps.push({
    currentState,
    input: "",
    remainingInput: input,
    action: "Initial state",
  });

  for (let i = 0; i < input.length; i++) {
    const symbol = input[i];
    const trans = dfa.transitions.find(
      (t) => t.from === currentState && t.symbol === symbol
    );
    
    if (!trans) {
      steps.push({
        currentState: "∅",
        input: symbol,
        remainingInput: input.slice(i + 1),
        action: "No valid transition - REJECTED",
      });
      return { accepted: false, steps };
    }
    
    currentState = trans.to;
    const isDead = dfa.states.find(s => s.id === currentState)?.isDead;
    
    steps.push({
      currentState,
      input: symbol,
      remainingInput: input.slice(i + 1),
      action: isDead 
        ? `Read '${symbol}', transitioned to ${currentState} - DEAD STATE (trapped)` 
        : `Read '${symbol}', transitioned to ${currentState}`,
    });
  }

  const accepted = dfa.finalStates.includes(currentState);
  
  steps.push({
    currentState,
    input: "",
    remainingInput: "",
    action: accepted ? "String ACCEPTED - in final state" : "String REJECTED - not in final state",
  });

  return { accepted, steps };
}

// ===== COMPONENTS =====
function TransitionTable({ 
  automaton, 
  title, 
  activeState, 
  activeSymbol 
}: { 
  automaton: Automaton; 
  title: string;
  activeState?: string;
  activeSymbol?: string;
}) {
  const { states, transitions, alphabet } = automaton;
  
  const getTransitions = (stateId: string, symbol: string) => {
    const trans = transitions.filter(
      (t) => t.from === stateId && t.symbol === symbol
    );
    if (trans.length === 0) return "∅";
    return trans.map((t) => t.to).join(", ");
  };

  const getEpsilonTransitions = (stateId: string) => {
    const trans = transitions.filter((t) => t.from === stateId && t.isEpsilon);
    if (trans.length === 0) return "∅";
    return trans.map((t) => t.to).join(", ");
  };

  const hasEpsilon = transitions.some((t) => t.isEpsilon);

  return (
    <div className="bg-white border-2 rounded-lg p-4">
      <h3 className="text-lg font-semibold mb-3">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-300 px-4 py-2 text-left font-semibold">State</th>
              {alphabet.map((symbol) => (
                <th 
                  key={symbol} 
                  className={`border border-gray-300 px-4 py-2 text-center font-semibold transition-colors ${
                    activeSymbol === symbol ? 'bg-orange-200' : ''
                  }`}
                >
                  {symbol}
                </th>
              ))}
              {hasEpsilon && (
                <th className={`border border-gray-300 px-4 py-2 text-center font-semibold transition-colors ${
                  activeSymbol === 'ε' ? 'bg-orange-200' : ''
                }`}>
                  ε
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {states.map((state) => {
              const isActiveRow = activeState && (
                activeState === state.id || 
                activeState.split(',').includes(state.id)
              );
              
              return (
                <tr 
                  key={state.id} 
                  className={`transition-colors ${
                    isActiveRow && state.isDead ? 'bg-red-100' :
                    isActiveRow ? 'bg-blue-100' : 'hover:bg-gray-50'
                  }`}
                >
                  <td className={`border border-gray-300 px-4 py-2 font-mono font-semibold ${
                    isActiveRow && state.isDead ? 'bg-red-200' :
                    isActiveRow ? 'bg-blue-200' : ''
                  }`}>
                    {state.id}
                    {state.isInitial && " (→)"}
                    {state.isFinal && " (*)"}
                    {state.isDead && " (DEAD)"}
                  </td>
                  {alphabet.map((symbol) => {
                    const isActiveCell = isActiveRow && activeSymbol === symbol;
                    return (
                      <td 
                        key={symbol} 
                        className={`border border-gray-300 px-4 py-2 text-center font-mono transition-all ${
                          isActiveCell && state.isDead
                            ? 'bg-red-400 font-bold text-red-900 scale-105 shadow-lg' 
                            : isActiveCell 
                            ? 'bg-orange-300 font-bold text-orange-900 scale-105 shadow-lg' 
                            : ''
                        }`}
                      >
                        {getTransitions(state.id, symbol)}
                      </td>
                    );
                  })}
                  {hasEpsilon && (
                    <td className={`border border-gray-300 px-4 py-2 text-center font-mono transition-all ${
                      isActiveRow && activeSymbol === 'ε' 
                        ? 'bg-orange-300 font-bold text-orange-900 scale-105 shadow-lg' 
                        : ''
                    }`}>
                      {getEpsilonTransitions(state.id)}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 text-sm text-gray-600 space-y-1">
        <p>→ = Initial State</p>
        <p>* = Final/Accepting State</p>
        <p>∅ = No transition</p>
        {activeState && (
          <p className="font-semibold text-blue-600">
            🔵 Currently simulating: {activeState} reading '{activeSymbol || '—'}'
          </p>
        )}
      </div>
    </div>
  );
}

function MinimizationTable({ table, states }: { table: MinimizationPair[][]; states: string[] }) {
  return (
    <div className="bg-white border-2 rounded-lg p-4">
      <h3 className="text-lg font-semibold mb-3">Table Filling Algorithm (Minimization)</h3>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-300 px-3 py-2 text-left font-semibold">States</th>
              {states.slice(0, -1).map((state) => (
                <th key={state} className="border border-gray-300 px-3 py-2 text-center font-semibold">
                  {state}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.map((row, i) => {
              if (row.length === 0) return null;
              return (
                <tr key={i} className="hover:bg-gray-50">
                  <td className="border border-gray-300 px-3 py-2 font-mono font-semibold">
                    {states[i]}
                  </td>
                  {row.map((cell, j) => (
                    <td
                      key={j}
                      className={`border border-gray-300 px-3 py-2 text-center font-bold ${
                        cell.marked ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"
                      }`}
                      title={cell.reason || ""}
                    >
                      {cell.marked ? "✗" : "✓"}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 text-sm text-gray-600 space-y-1">
        <p><span className="font-bold text-red-700">✗</span> = Distinguishable states (marked) - cannot be merged</p>
        <p><span className="font-bold text-green-700">✓</span> = Equivalent states (not marked) - can be merged</p>
        <p className="text-xs italic">Hover over cells to see the reason for marking</p>
      </div>
    </div>
  );
}

function AutomataVisualizer({ automaton, title, activeStates = new Set(), activeTransition }: {
  automaton: Automaton;
  title: string;
  activeStates?: Set<string>;
  activeTransition?: { from: string; to: string; symbol: string };
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const states = automaton.states;
    const statePositions = new Map<string, { x: number; y: number }>();
    
    // Use fixed column-based layout to avoid tangling
    const columns: string[][] = [];
    const visited = new Set<string>();
    const initialState = states.find(s => s.isInitial);
    
    if (initialState) {
      // BFS to assign columns
      const queue: Array<{id: string, col: number}> = [{id: initialState.id, col: 0}];
      const stateToColumn = new Map<string, number>();
      stateToColumn.set(initialState.id, 0);
      
      while (queue.length > 0) {
        const {id, col} = queue.shift()!;
        if (visited.has(id)) continue;
        visited.add(id);
        
        if (!columns[col]) columns[col] = [];
        columns[col].push(id);
        
        // Find outgoing transitions (non-self-loops)
        const outgoing = automaton.transitions.filter(t => t.from === id && t.to !== id);
        for (const trans of outgoing) {
          if (!visited.has(trans.to) && !stateToColumn.has(trans.to)) {
            stateToColumn.set(trans.to, col + 1);
            queue.push({id: trans.to, col: col + 1});
          }
        }
      }
      
      // Add any unvisited states to the last column
      states.forEach(s => {
        if (!visited.has(s.id)) {
          const lastCol = columns.length;
          if (!columns[lastCol]) columns[lastCol] = [];
          columns[lastCol].push(s.id);
        }
      });
    }

    // Position states based on columns
    const padding = 120;
    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;
    const numColumns = columns.length;
    const columnWidth = (canvasWidth - 2 * padding) / Math.max(numColumns - 1, 1);
    
    columns.forEach((col, colIdx) => {
      const x = numColumns === 1 ? canvasWidth / 2 : padding + colIdx * columnWidth;
      const numStates = col.length;
      const verticalSpacing = (canvasHeight - 2 * padding) / Math.max(numStates + 1, 1);
      
      col.forEach((stateId, rowIdx) => {
        const y = padding + (rowIdx + 1) * verticalSpacing;
        statePositions.set(stateId, { x, y });
      });
    });

    // Group transitions by from-to pair to handle multiple symbols
    const transitionGroups = new Map<string, Transition[]>();
    automaton.transitions.forEach(trans => {
      const key = `${trans.from}-${trans.to}`;
      if (!transitionGroups.has(key)) {
        transitionGroups.set(key, []);
      }
      transitionGroups.get(key)!.push(trans);
    });

    // Draw transitions
    transitionGroups.forEach((transitions, key) => {
      const firstTrans = transitions[0];
      const from = statePositions.get(firstTrans.from);
      const to = statePositions.get(firstTrans.to);
      if (!from || !to) return;

      // Combine symbols
      const symbols = transitions.map(t => t.symbol).join(", ");
      
      const isActive = transitions.some(t => 
        activeTransition?.from === t.from &&
        activeTransition?.to === t.to &&
        activeTransition?.symbol === t.symbol
      );

      const toState = automaton.states.find(s => s.id === firstTrans.to);
      const isToDeadState = toState?.isDead && activeStates.has(toState.id);

      ctx.strokeStyle = isActive && isToDeadState ? "#dc2626" : isActive ? "#f59e0b" : "#64748b";
      ctx.fillStyle = isActive && isToDeadState ? "#dc2626" : isActive ? "#f59e0b" : "#64748b";
      ctx.lineWidth = isActive ? 4 : 2;

      if (firstTrans.from === firstTrans.to) {
        // Self-loop drawn on the right side to avoid overlapping other transitions
        const loopRadius = 35;
        const loopOffsetX = 45;
        const loopOffsetY = 0;
        ctx.beginPath();
        ctx.arc(from.x + loopOffsetX, from.y + loopOffsetY, loopRadius, -Math.PI / 2, Math.PI / 2, false);
        ctx.stroke();

        // Arrow for self-loop at the bottom of the arc
        const arrowX = from.x + loopOffsetX;
        const arrowY = from.y + loopOffsetY + loopRadius;
        const arrowAngle = Math.PI / 2; // pointing down
        const arrowSize = 15;
        ctx.beginPath();
        ctx.moveTo(arrowX, arrowY);
        ctx.lineTo(
          arrowX - arrowSize * Math.cos(arrowAngle - Math.PI / 6),
          arrowY - arrowSize * Math.sin(arrowAngle - Math.PI / 6)
        );
        ctx.lineTo(
          arrowX - arrowSize * Math.cos(arrowAngle + Math.PI / 6),
          arrowY - arrowSize * Math.sin(arrowAngle + Math.PI / 6)
        );
        ctx.closePath();
        ctx.fill();

        ctx.font = "bold 14px monospace";
        ctx.textAlign = "center";
        ctx.fillText(symbols, from.x + loopOffsetX + loopRadius + 18, from.y + loopOffsetY);
      } else {
        // Regular transition - use straight or curved line
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        // Check for reverse transition
        const reverseKey = `${firstTrans.to}-${firstTrans.from}`;
        const hasReverse = transitionGroups.has(reverseKey);
        
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        
        if (hasReverse) {
          // Curved line for bidirectional edges
          const offsetFactor = 0.15;
          const perpX = -dy / dist * dist * offsetFactor;
          const perpY = dx / dist * dist * offsetFactor;
          
          const midX = (from.x + to.x) / 2;
          const midY = (from.y + to.y) / 2;
          const controlX = midX + perpX;
          const controlY = midY + perpY;
          
          ctx.quadraticCurveTo(controlX, controlY, to.x, to.y);
          ctx.stroke();

          // Arrow - positioned before reaching the target state circle
          const stateRadius = 35;
          const angle = Math.atan2(to.y - controlY, to.x - controlX);
          const arrowX = to.x - stateRadius * Math.cos(angle);
          const arrowY = to.y - stateRadius * Math.sin(angle);
          const arrowSize = 18;
          
          ctx.beginPath();
          ctx.moveTo(arrowX, arrowY);
          ctx.lineTo(
            arrowX - arrowSize * Math.cos(angle - Math.PI / 6),
            arrowY - arrowSize * Math.sin(angle - Math.PI / 6)
          );
          ctx.lineTo(
            arrowX - arrowSize * Math.cos(angle + Math.PI / 6),
            arrowY - arrowSize * Math.sin(angle + Math.PI / 6)
          );
          ctx.closePath();
          ctx.fill();

          // Label
          ctx.font = "bold 14px monospace";
          ctx.textAlign = "center";
          ctx.fillText(symbols, controlX, controlY - 8);
        } else {
          // Straight line - stop before reaching the state circle
          const stateRadius = 35;
          const angle = Math.atan2(dy, dx);
          const endX = to.x - stateRadius * Math.cos(angle);
          const endY = to.y - stateRadius * Math.sin(angle);
          
          ctx.lineTo(endX, endY);
          ctx.stroke();

          // Arrow - positioned at the end of the line, before the circle
          const arrowSize = 18;
          ctx.beginPath();
          ctx.moveTo(endX, endY);
          ctx.lineTo(
            endX - arrowSize * Math.cos(angle - Math.PI / 6),
            endY - arrowSize * Math.sin(angle - Math.PI / 6)
          );
          ctx.lineTo(
            endX - arrowSize * Math.cos(angle + Math.PI / 6),
            endY - arrowSize * Math.sin(angle + Math.PI / 6)
          );
          ctx.closePath();
          ctx.fill();

          // Label at midpoint
          const midX = (from.x + to.x) / 2;
          const midY = (from.y + to.y) / 2;
          ctx.font = "bold 14px monospace";
          ctx.textAlign = "center";
          ctx.fillText(symbols, midX, midY - 8);
        }
      }
    });

    // Draw states
    states.forEach((state) => {
      const pos = statePositions.get(state.id);
      if (!pos) return;

      const isActive = activeStates.has(state.id);
      const shouldGlow = isActive && state.isDead;
      
      const radius = 35;
      
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
      
      // Only glow dead state when active
      if (shouldGlow) {
        ctx.fillStyle = "#dc2626";
        ctx.shadowColor = "#dc2626";
        ctx.shadowBlur = 25;
      } else if (state.isDead) {
        ctx.fillStyle = "#ef4444";
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
      } else if (state.isInitial) {
        ctx.fillStyle = isActive ? "#16a34a" : "#22c55e";
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
      } else if (state.isFinal) {
        ctx.fillStyle = isActive ? "#2563eb" : "#3b82f6";
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = isActive ? "#f59e0b" : "#e2e8f0";
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
      }
      
      ctx.fill();
      
      ctx.strokeStyle = state.isDead ? "#991b1b" : "#1e293b";
      ctx.lineWidth = shouldGlow ? 4 : 3;
      ctx.stroke();

      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;

      if (state.isFinal) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, radius + 5, 0, Math.PI * 2);
        ctx.strokeStyle = state.isDead ? "#991b1b" : "#1e293b";
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      ctx.fillStyle = (state.isInitial || state.isFinal || state.isDead) ? "#ffffff" : "#1e293b";
      ctx.font = "bold 15px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.id, pos.x, pos.y);

      if (state.isInitial) {
        ctx.strokeStyle = "#16a34a";
        ctx.fillStyle = "#16a34a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(pos.x - 70, pos.y);
        ctx.lineTo(pos.x - 40, pos.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(pos.x - 40, pos.y);
        ctx.lineTo(pos.x - 50, pos.y - 6);
        ctx.lineTo(pos.x - 50, pos.y + 6);
        ctx.closePath();
        ctx.fill();
      }
    });
  }, [automaton, activeStates, activeTransition]);

  return (
    <div className="space-y-2">
      <h3 className="text-lg font-semibold">{title}</h3>
      <div className="border-2 rounded-lg p-4 bg-white overflow-x-auto">
        <canvas
          ref={canvasRef}
          width={2000}
          height={900}
          className="max-w-full"
        />
      </div>
      <div className="text-sm text-white-600 space-y-1 mt-2">
        <p><span className="inline-block w-4 h-4 bg-green-500 rounded-full"></span> Green = Initial State</p>
        <p><span className="inline-block w-4 h-4 bg-blue-500 rounded-full"></span> Blue = Final/Accepting State</p>
        <p><span className="inline-block w-4 h-4 bg-red-500 rounded-full"></span> <strong>Red = Dead/Trap State (glows only when simulation reaches it)</strong></p>
        <p><span className="inline-block w-4 h-4 bg-gray-300 rounded-full"></span> Gray = Normal State</p>
      </div>
    </div>
  );
}

// ===== MAIN APP =====
export default function Visualizer() {
  const REGEX = "(a + ab*b + ba*a)*(cb + bc*)a";
  
  const [inputString, setInputString] = useState("");
  const [nfa] = useState(() => constructNFA());
  const [dfa] = useState(() => subsetConstruction(constructNFA()));
  const [minResult] = useState(() => minimizeDFA(subsetConstruction(constructNFA())));
  const [nfaSimulation, setNfaSimulation] = useState<any>(null);
  const [dfaSimulation, setDfaSimulation] = useState<any>(null);
  const [minDfaSimulation, setMinDfaSimulation] = useState<any>(null);
  
  const [currentStage, setCurrentStage] = useState<"none" | "nfa" | "dfa" | "minDfa">("none");
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [animationSpeed, setAnimationSpeed] = useState(1);
  const [message, setMessage] = useState("");
  
  const nfaSectionRef = useRef<HTMLDivElement>(null);
  const dfaSectionRef = useRef<HTMLDivElement>(null);
  const minDfaSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isPlaying) return;

    const currentSimulation = 
      currentStage === "nfa" ? nfaSimulation :
      currentStage === "dfa" ? dfaSimulation :
      currentStage === "minDfa" ? minDfaSimulation : null;

    if (currentSimulation) {
      const delay = 1000 / animationSpeed;
      
      const timer = setInterval(() => {
        setCurrentStep((prev) => {
          if (prev < currentSimulation.steps.length - 1) {
            return prev + 1;
          } else {
            setIsPlaying(false);
            return prev;
          }
        });
      }, delay);

      return () => clearInterval(timer);
    }
  }, [isPlaying, animationSpeed, currentStage, nfaSimulation, dfaSimulation, minDfaSimulation]);

  useEffect(() => {
    if (currentStage === "nfa" && nfaSectionRef.current) {
      nfaSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (currentStage === "dfa" && dfaSectionRef.current) {
      dfaSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (currentStage === "minDfa" && minDfaSectionRef.current) {
      minDfaSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [currentStage]);

  const handleValidate = () => {
    if (!inputString) {
      setMessage("⚠️ Please enter a string to validate");
      return;
    }

    const validSymbols = new Set(["a", "b", "c"]);
    for (const char of inputString) {
      if (!validSymbols.has(char)) {
        setMessage(`❌ Invalid symbol '${char}'. Only a, b, c are allowed.`);
        return;
      }
    }

    setCurrentStep(0);
    setIsPlaying(false);
    setCurrentStage("nfa");

    const nfaResult = simulateNFA(inputString, nfa);
    setNfaSimulation(nfaResult);

    const dfaResult = simulateDFA(inputString, dfa);
    setDfaSimulation(dfaResult);
    
    const minDfaResult = simulateDFA(inputString, minResult.minimizedDFA);
    setMinDfaSimulation(minDfaResult);

    if (nfaResult.accepted) {
      setMessage(`✅ String "${inputString}" is ACCEPTED!`);
    } else {
      setMessage(`❌ String "${inputString}" is REJECTED!`);
    }

    setTimeout(() => setIsPlaying(true), 500);
  };

  const getActiveStates = (stage: string): Set<string> => {
    const simulation = 
      stage === "nfa" ? nfaSimulation :
      stage === "dfa" ? dfaSimulation :
      stage === "minDfa" ? minDfaSimulation : null;

    if (!simulation || currentStep >= simulation.steps.length) return new Set<string>();
    const step = simulation.steps[currentStep];
    return new Set<string>(step.currentState.split(",").filter((s: string) => s !== "∅"));
  };

  const getActiveTransition = (stage: string) => {
    const simulation = 
      stage === "nfa" ? nfaSimulation :
      stage === "dfa" ? dfaSimulation :
      stage === "minDfa" ? minDfaSimulation : null;

    if (!simulation || currentStep === 0 || currentStep >= simulation.steps.length) return undefined;
    const prevStep = simulation.steps[currentStep - 1];
    const currStep = simulation.steps[currentStep];
    
    if (currStep.input && prevStep.currentState !== "∅" && currStep.currentState !== "∅") {
      return {
        from: prevStep.currentState.split(",")[0],
        to: currStep.currentState.split(",")[0],
        symbol: currStep.input,
      };
    }
    return undefined;
  };

  const getCurrentReadingSymbol = (stage: string): string | undefined => {
    const simulation = 
      stage === "nfa" ? nfaSimulation :
      stage === "dfa" ? dfaSimulation :
      stage === "minDfa" ? minDfaSimulation : null;

    if (!simulation || currentStep >= simulation.steps.length) return undefined;
    const step = simulation.steps[currentStep];
    return step.input || undefined;
  };

  const getPreviousState = (stage: string): string | undefined => {
    const simulation = 
      stage === "nfa" ? nfaSimulation :
      stage === "dfa" ? dfaSimulation :
      stage === "minDfa" ? minDfaSimulation : null;

    if (!simulation || currentStep === 0 || currentStep >= simulation.steps.length) return undefined;
    const prevStep = simulation.steps[currentStep - 1];
    return prevStep.currentState !== "∅" ? prevStep.currentState : undefined;
  };

  const currentSimulation = 
    currentStage === "nfa" ? nfaSimulation :
    currentStage === "dfa" ? dfaSimulation :
    currentStage === "minDfa" ? minDfaSimulation : null;

  const currentStepData = currentSimulation?.steps[currentStep];
  const progress = currentSimulation ? ((currentStep + 1) / currentSimulation.steps.length) * 100 : 0;

  return (
    <div className="min-h-screen bg-transparent">
      {/* Header */}
      <header className="border-b-2 bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <h1 className="text-3xl font-bold text-blue-600">
            Finite Automata Visualizer
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Regular Expression: <span className="font-mono font-semibold text-gray-900">{REGEX}</span>
          </p>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-12">
        {/* Input Section */}
        <div className="p-6 bg-white border-2 rounded-lg shadow-lg">
          <h2 className="text-2xl font-bold mb-4">String Validation</h2>
          <div className="flex gap-4">
            <input
              type="text"
              placeholder="Enter string (e.g., cba, ba, cbbbba)"
              value={inputString}
              onChange={(e) => setInputString(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleValidate()}
              className="flex-1 px-4 py-2 border-2 rounded-lg font-mono text-lg"
            />
            <button
              onClick={handleValidate}
              className="px-8 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition"
            >
              Validate
            </button>
          </div>
          <p className="text-sm text-gray-600 mt-3">
            Alphabet: {"{a, b, c}"} | Example valid strings: aba, acba
          </p>
          {message && (
            <div className={`mt-4 p-3 rounded-lg font-semibold ${
              message.includes("ACCEPTED") ? "bg-green-100 text-green-800" :
              message.includes("REJECTED") ? "bg-red-100 text-red-800" :
              "bg-yellow-100 text-yellow-800"
            }`}>
              {message}
            </div>
          )}
        </div>

        {/* Simulation Controller */}
        {currentStage !== "none" && currentSimulation && (
          <div className="p-6 bg-white border-2 border-blue-500 rounded-lg shadow-lg">
            <div className="space-y-4">
              {/* String Display */}
              <div className="text-center">
                <h3 className="text-lg font-semibold mb-2">
                  Simulating: <span className="font-mono text-blue-600">{inputString}</span>
                </h3>
                <div className="flex items-center justify-center gap-1 text-2xl font-mono">
                  {inputString.split("").map((char, idx) => (
                    <span
                      key={idx}
                      className={`px-2 py-1 rounded transition-all duration-300 ${
                        idx < inputString.length - (currentStepData?.remainingInput?.length || 0)
                          ? "bg-blue-200 font-bold"
                          : idx === inputString.length - (currentStepData?.remainingInput?.length || 0)
                          ? "bg-orange-500 text-white font-bold scale-110"
                          : "bg-gray-200 text-gray-500"
                      }`}
                    >
                      {char}
                    </span>
                  ))}
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-2">
                <div className="flex justify-between text-sm text-gray-600">
                  <span>Step {currentStep + 1} of {currentSimulation.steps.length}</span>
                  <span>{Math.round(progress)}%</span>
                </div>
                <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>

              {/* Current State Info */}
              <div className="bg-gray-100 p-4 rounded-lg">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="font-semibold text-gray-600">Current State(s):</span>
                    <p className="font-mono text-lg mt-1">{currentStepData?.currentState}</p>
                  </div>
                  <div>
                    <span className="font-semibold text-gray-600">Reading:</span>
                    <p className="font-mono text-lg mt-1">{currentStepData?.input || "—"}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <span className="font-semibold text-gray-600">Action:</span>
                  <p className={`mt-1 font-medium ${
                    currentStepData?.action.includes("ACCEPTED") ? "text-green-600" :
                    currentStepData?.action.includes("REJECTED") ? "text-red-600" :
                    currentStepData?.action.includes("DEAD STATE") ? "text-red-600 font-bold" :
                    "text-gray-900"
                  }`}>
                    {currentStepData?.action}
                  </p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={() => { setCurrentStep(0); setIsPlaying(false); }}
                  disabled={currentStep === 0}
                  className="p-2 border rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RotateCcw size={20} />
                </button>

                <button
                  onClick={() => { if (currentStep > 0) { setCurrentStep(currentStep - 1); setIsPlaying(false); } }}
                  disabled={currentStep === 0}
                  className="p-2 border rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <SkipBack size={20} />
                </button>

                <button
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="px-8 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
                >
                  {isPlaying ? <><Pause size={20} /> Pause</> : <><Play size={20} /> Play</>}
                </button>

                <button
                  onClick={() => { if (currentStep < currentSimulation.steps.length - 1) { setCurrentStep(currentStep + 1); setIsPlaying(false); } }}
                  disabled={currentStep === currentSimulation.steps.length - 1}
                  className="p-2 border rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <SkipForward size={20} />
                </button>
              </div>

              {/* Speed Control */}
              <div className="space-y-2">
                <div className="flex justify-between text-sm text-gray-600">
                  <span>Animation Speed</span>
                  <span>{animationSpeed}x</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="3"
                  step="0.5"
                  value={animationSpeed}
                  onChange={(e) => setAnimationSpeed(parseFloat(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
          </div>
        )}

        {/* NFA Section */}
        {currentStage === "nfa" && nfaSimulation && (
          <section ref={nfaSectionRef} className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="h-1 w-12 bg-blue-600 rounded" />
              <h2 className="text-3xl font-bold">Step 1: NFA (Thompson's Construction)</h2>
            </div>

            <AutomataVisualizer
              automaton={nfa}
              title="Non-deterministic Finite Automaton (with ε-transitions after each symbol)"
              activeStates={getActiveStates("nfa")}
              activeTransition={getActiveTransition("nfa")}
            />

            <TransitionTable
              automaton={nfa}
              title="NFA Transition Table"
              activeState={getPreviousState("nfa")}
              activeSymbol={getCurrentReadingSymbol("nfa")}
            />

            <div className="flex justify-center pt-6">
              <button
                onClick={() => { setCurrentStage("dfa"); setCurrentStep(0); setIsPlaying(false); setTimeout(() => setIsPlaying(true), 500); }}
                className="px-12 py-3 bg-blue-600 text-white text-lg font-semibold rounded-lg hover:bg-blue-700"
              >
                Continue to DFA →
              </button>
            </div>
          </section>
        )}

        {/* DFA Section */}
        {currentStage === "dfa" && dfaSimulation && (
          <section ref={dfaSectionRef} className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="h-1 w-12 bg-blue-600 rounded" />
              <h2 className="text-3xl font-bold">Step 2: DFA (Subset Construction)</h2>
            </div>

            <AutomataVisualizer
              automaton={dfa}
              title="Deterministic Finite Automaton (with Dead State)"
              activeStates={getActiveStates("dfa")}
              activeTransition={getActiveTransition("dfa")}
            />

            <TransitionTable
              automaton={dfa}
              title="DFA Transition Table"
              activeState={getPreviousState("dfa")}
              activeSymbol={getCurrentReadingSymbol("dfa")}
            />

            <div className="flex justify-center gap-4 pt-6">
              <button
                onClick={() => { setCurrentStage("nfa"); setCurrentStep(0); setIsPlaying(false); }}
                className="px-8 py-3 border-2 text-lg rounded-lg hover:bg-gray-100"
              >
                ← Back to NFA
              </button>
              <button
                onClick={() => { setCurrentStage("minDfa"); setCurrentStep(0); setIsPlaying(false); setTimeout(() => setIsPlaying(true), 500); }}
                className="px-12 py-3 bg-blue-600 text-white text-lg font-semibold rounded-lg hover:bg-blue-700"
              >
                Continue to Minimized DFA →
              </button>
            </div>
          </section>
        )}

        {/* Minimized DFA Section */}
        {currentStage === "minDfa" && minDfaSimulation && (
          <section ref={minDfaSectionRef} className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="h-1 w-12 bg-blue-600 rounded" />
              <h2 className="text-3xl font-bold">Step 3: Minimized DFA (Table Filling)</h2>
            </div>

            <MinimizationTable
              table={minResult.fillingTable}
              states={dfa.states.map((s) => s.id)}
            />

            <AutomataVisualizer
              automaton={minResult.minimizedDFA}
              title="Minimized Deterministic Finite Automaton"
              activeStates={getActiveStates("minDfa")}
              activeTransition={getActiveTransition("minDfa")}
            />

            <TransitionTable
              automaton={minResult.minimizedDFA}
              title="Minimized DFA Transition Table"
              activeState={getPreviousState("minDfa")}
              activeSymbol={getCurrentReadingSymbol("minDfa")}
            />

            <div className="flex justify-center gap-4 pt-6">
              <button
                onClick={() => { setCurrentStage("dfa"); setCurrentStep(0); setIsPlaying(false); }}
                className="px-8 py-3 border-2 text-lg rounded-lg hover:bg-gray-100"
              >
                ← Back to DFA
              </button>
              <button
                onClick={() => {
                  setCurrentStage("none");
                  setInputString("");
                  setNfaSimulation(null);
                  setDfaSimulation(null);
                  setMinDfaSimulation(null);
                  setCurrentStep(0);
                  setMessage("");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="px-12 py-3 bg-green-600 text-white text-lg font-semibold rounded-lg hover:bg-green-700"
              >
                ✓ Complete - Test Another String
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t-2 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <p className="text-center text-lg font-semibold">
          </p>
          <p className="text-center text-sm text-gray-600 mt-1">
            Theory of Automata & Formal Languages
          </p>
        </div>
      </footer>
    </div>
  );
}
