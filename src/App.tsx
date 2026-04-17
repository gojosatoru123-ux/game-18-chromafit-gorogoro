import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, RotateCcw, Zap } from 'lucide-react';
import useSound from 'use-sound';

// --- Types & Constants ---
type ShapeDef = { m: number[][]; c: string };

const SFX_PLACE = 'https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3';
const SFX_CLEAR = 'https://assets.mixkit.co/active_storage/sfx/2018/2018-preview.mp3';
const SFX_GAMEOVER = 'https://assets.mixkit.co/active_storage/sfx/3136/3136-preview.mp3';

const SHAPE_DEFS: ShapeDef[] = [
  { m: [[1]], c: 'from-rose-400 to-rose-500' },
  { m: [[1, 1], [1, 1]], c: 'from-blue-400 to-blue-500' },
  { m: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], c: 'from-purple-400 to-purple-500' },
  { m: [[1, 1]], c: 'from-emerald-400 to-emerald-500' },
  { m: [[1], [1]], c: 'from-emerald-400 to-emerald-500' },
  { m: [[1, 1, 1]], c: 'from-amber-400 to-amber-500' },
  { m: [[1], [1], [1]], c: 'from-amber-400 to-amber-500' },
  { m: [[1, 1, 1, 1]], c: 'from-orange-400 to-orange-500' },
  { m: [[1], [1], [1], [1]], c: 'from-orange-400 to-orange-500' },
  { m: [[1, 1, 1, 1, 1]], c: 'from-teal-400 to-teal-500' },
  { m: [[1], [1], [1], [1], [1]], c: 'from-teal-400 to-teal-500' },
  { m: [[1, 1], [1, 0]], c: 'from-pink-400 to-pink-500' },
  { m: [[1, 1], [0, 1]], c: 'from-pink-400 to-pink-500' },
  { m: [[1, 0], [1, 1]], c: 'from-pink-400 to-pink-500' },
  { m: [[0, 1], [1, 1]], c: 'from-pink-400 to-pink-500' },
  { m: [[1, 1, 1], [1, 0, 0], [1, 0, 0]], c: 'from-indigo-400 to-indigo-500' },
  { m: [[1, 1, 1], [0, 0, 1], [0, 0, 1]], c: 'from-indigo-400 to-indigo-500' },
  { m: [[1, 0, 0], [1, 0, 0], [1, 1, 1]], c: 'from-indigo-400 to-indigo-500' },
  { m: [[0, 0, 1], [0, 0, 1], [1, 1, 1]], c: 'from-indigo-400 to-indigo-500' },
];

const GRID_SIZE = 10;

// --- Helpers ---
const canPlace = (grid: (string | null)[][], shape: ShapeDef, startX: number, startY: number) => {
  for (let y = 0; y < shape.m.length; y++) {
    for (let x = 0; x < shape.m[y].length; x++) {
      if (shape.m[y][x]) {
        const gx = startX + x;
        const gy = startY + y;
        if (gy < 0 || gy >= GRID_SIZE || gx < 0 || gx >= GRID_SIZE) return false;
        if (grid[gy][gx] !== null) return false;
      }
    }
  }
  return true;
};

type FloatingText = { id: string; text: string; x: number; y: number; color: string; size: string };

export default function App() {
  const [grid, setGrid] = useState<(string | null)[][]>(Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(null)));
  const [hand, setHand] = useState<(ShapeDef | null)[]>([null, null, null]);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [combo, setCombo] = useState(0); // Combo multiplier
  const [gameOver, setGameOver] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [clearingCells, setClearingCells] = useState<{x: number, y: number}[]>([]);
  const [cellSize, setCellSize] = useState(0);
  const [shake, setShake] = useState(false);
  const [floatingTexts, setFloatingTexts] = useState<FloatingText[]>([]);
  
  const [playPlace] = useSound(SFX_PLACE, { volume: 0.5 });
  const [playClear] = useSound(SFX_CLEAR, { volume: 0.6 });
  const [playGameOver] = useSound(SFX_GAMEOVER, { volume: 0.5 });

  // Custom Drag State
  const [dragState, setDragState] = useState<{
    shapeIndex: number;
    x: number;
    y: number;
    shape: ShapeDef;
  } | null>(null);

  const [hoverPos, setHoverPos] = useState<{ x: number, y: number } | null>(null);

  const gridRef = useRef<HTMLDivElement>(null);

  // Measure cell size
  useEffect(() => {
    const updateSize = () => {
      if (gridRef.current) {
        const firstCell = gridRef.current.querySelector('.grid-cell');
        if (firstCell) {
          setCellSize(firstCell.getBoundingClientRect().width);
        }
      }
    };
    updateSize();
    setTimeout(updateSize, 100);
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Load high score
  useEffect(() => {
    const saved = localStorage.getItem('chromaFitHighScore');
    if (saved) setHighScore(parseInt(saved, 10));
  }, []);

  // Save high score
  useEffect(() => {
    if (score > highScore) {
      setHighScore(score);
      localStorage.setItem('chromaFitHighScore', score.toString());
    }
  }, [score, highScore]);

  // Refill hand
  useEffect(() => {
    if (isProcessing) return;
    if (hand.every(s => s === null)) {
      setHand([
        SHAPE_DEFS[Math.floor(Math.random() * SHAPE_DEFS.length)],
        SHAPE_DEFS[Math.floor(Math.random() * SHAPE_DEFS.length)],
        SHAPE_DEFS[Math.floor(Math.random() * SHAPE_DEFS.length)]
      ]);
    }
  }, [hand, isProcessing]);

  // Check Game Over
  useEffect(() => {
    if (isProcessing || dragState) return;
    if (hand.every(s => s === null)) return;
    if (gameOver) return;

    let canPlay = false;
    for (const shape of hand) {
      if (!shape) continue;
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if (canPlace(grid, shape, x, y)) {
            canPlay = true;
            break;
          }
        }
        if (canPlay) break;
      }
      if (canPlay) break;
    }

    if (!canPlay) {
      playGameOver();
      setGameOver(true);
    }
  }, [grid, hand, isProcessing, dragState, gameOver, playGameOver]);

  const resetGame = useCallback(() => {
    setGrid(Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(null)));
    setHand([null, null, null]);
    setScore(0);
    setCombo(0);
    setGameOver(false);
    setHoverPos(null);
    setClearingCells([]);
    setIsProcessing(false);
    setDragState(null);
  }, []);

  const addFloatingText = (text: string, x: number, y: number, color: string, size: string) => {
    const id = Date.now().toString() + Math.random().toString();
    setFloatingTexts(prev => [...prev, { id, text, x, y, color, size }]);
    setTimeout(() => {
      setFloatingTexts(prev => prev.filter(ft => ft.id !== id));
    }, 1500);
  };

  // --- Custom Drag Logic ---
  const handlePointerDown = (e: React.PointerEvent, index: number) => {
    if (isProcessing || gameOver || !hand[index]) return;
    e.preventDefault();
    
    setDragState({
      shapeIndex: index,
      x: e.clientX,
      y: e.clientY,
      shape: hand[index]!
    });
  };

  const handlePointerMove = useCallback((e: PointerEvent) => {
    if (!dragState || !gridRef.current) return;

    setDragState(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null);

    const gridRect = gridRef.current.getBoundingClientRect();
    const shape = dragState.shape;
    
    const isMobile = window.innerWidth < 640;
    const gridPadding = isMobile ? 6 : 8;
    const gridGap = isMobile ? 2 : 4;

    const shapeWidth = shape.m[0].length * cellSize + (shape.m[0].length - 1) * gridGap;
    const shapeHeight = shape.m.length * cellSize + (shape.m.length - 1) * gridGap;
    
    const floatX = e.clientX - shapeWidth / 2;
    const floatY = e.clientY - shapeHeight - 40;

    const gridOffsetX = gridRect.left + gridPadding;
    const gridOffsetY = gridRect.top + gridPadding;

    const cellStrideX = cellSize + gridGap;
    const cellStrideY = cellSize + gridGap;

    const x = Math.round((floatX - gridOffsetX) / cellStrideX);
    const y = Math.round((floatY - gridOffsetY) / cellStrideY);

    if (canPlace(grid, shape, x, y)) {
      setHoverPos({ x, y });
    } else {
      setHoverPos(null);
    }
  }, [dragState, grid, cellSize]);

  const placeShape = async (shapeIndex: number, startX: number, startY: number, shape: ShapeDef) => {
    setIsProcessing(true);
    playPlace();

    // 1. Place shape
    const newGrid = grid.map(row => [...row]);
    let blocksPlaced = 0;
    for (let y = 0; y < shape.m.length; y++) {
      for (let x = 0; x < shape.m[y].length; x++) {
        if (shape.m[y][x]) {
          newGrid[startY + y][startX + x] = shape.c;
          blocksPlaced++;
        }
      }
    }
    setGrid(newGrid);
    
    // 2. Remove from hand
    const newHand = [...hand];
    newHand[shapeIndex] = null;
    setHand(newHand);

    // 3. Check for clears
    const rowsToClear: number[] = [];
    const colsToClear: number[] = [];
    for (let y = 0; y < GRID_SIZE; y++) {
      if (newGrid[y].every(cell => cell !== null)) rowsToClear.push(y);
    }
    for (let x = 0; x < GRID_SIZE; x++) {
      let full = true;
      for (let y = 0; y < GRID_SIZE; y++) {
        if (newGrid[y][x] === null) full = false;
      }
      if (full) colsToClear.push(x);
    }

    const linesCleared = rowsToClear.length + colsToClear.length;

    if (linesCleared > 0) {
      playClear();
      const newCombo = combo + 1;
      setCombo(newCombo);
      
      const clearSet = new Set<string>();
      rowsToClear.forEach(y => {
        for (let x = 0; x < GRID_SIZE; x++) clearSet.add(`${x},${y}`);
      });
      colsToClear.forEach(x => {
        for (let y = 0; y < GRID_SIZE; y++) clearSet.add(`${x},${y}`);
      });
      
      const uniqueCellsToClear = Array.from(clearSet).map(str => {
        const [x, y] = str.split(',').map(Number);
        return {x, y};
      });

      setClearingCells(uniqueCellsToClear);

      // Shake effect if multiple lines
      if (linesCleared >= 2 || newCombo >= 2) {
        setShake(true);
        setTimeout(() => setShake(false), 400);
      }

      // Wait for pop animation
      await new Promise(resolve => setTimeout(resolve, 300));

      const clearedGrid = newGrid.map(row => [...row]);
      uniqueCellsToClear.forEach(({x, y}) => {
        clearedGrid[y][x] = null;
      });
      setGrid(clearedGrid);
      setClearingCells([]);

      // Calculate juicy points
      const points = linesCleared * linesCleared * 100 * newCombo;
      setScore(s => s + blocksPlaced * 10 + points);

      // Spawn Floating Text
      if (gridRef.current) {
        const rect = gridRef.current.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        addFloatingText(`+${points}`, centerX, centerY, 'text-sky-500', 'text-4xl');
        
        if (newCombo > 1) {
          addFloatingText(`${newCombo}x COMBO!`, centerX, centerY - 40, 'text-pink-500', 'text-2xl');
        }
        if (linesCleared >= 3) {
          addFloatingText(`AMAZING!`, centerX, centerY + 40, 'text-amber-500', 'text-3xl');
        } else if (linesCleared === 2) {
          addFloatingText(`GREAT!`, centerX, centerY + 40, 'text-emerald-500', 'text-2xl');
        }
      }

    } else {
      // No lines cleared, reset combo
      setCombo(0);
      setScore(s => s + blocksPlaced * 10);
    }

    setIsProcessing(false);
  };

  const handlePointerUp = useCallback(() => {
    if (!dragState) return;

    if (hoverPos) {
      placeShape(dragState.shapeIndex, hoverPos.x, hoverPos.y, dragState.shape);
    }
    
    setDragState(null);
    setHoverPos(null);
  }, [dragState, hoverPos]);

  useEffect(() => {
    if (dragState) {
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    }
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragState, handlePointerMove, handlePointerUp]);

  return (
    <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center p-4 font-sans bg-slate-50 bg-dots overflow-hidden touch-none relative">
      
      {/* Floating Texts Layer */}
      <AnimatePresence>
        {floatingTexts.map(ft => (
          <motion.div
            key={ft.id}
            initial={{ opacity: 0, y: 20, scale: 0.5, x: '-50%' }}
            animate={{ opacity: 1, y: -50, scale: 1, x: '-50%' }}
            exit={{ opacity: 0, y: -100, scale: 1.2, x: '-50%' }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className={`fixed font-black ${ft.color} ${ft.size} drop-shadow-md z-50 pointer-events-none whitespace-nowrap`}
            style={{ left: ft.x, top: ft.y }}
          >
            {ft.text}
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Header */}
      <div className="w-full max-w-[400px] sm:max-w-[450px] md:max-w-[500px] flex justify-between items-end mb-4 sm:mb-6 z-10">
        <div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-pink-500 via-purple-500 to-sky-500 tracking-tight drop-shadow-sm">
            CHROMA FIT
          </h1>
          <div className="flex items-center gap-1 sm:gap-2 mt-1">
            <p className="text-slate-500 font-bold text-xs sm:text-sm ml-1">BLOCK PUZZLE</p>
            {combo > 1 && (
              <motion.div 
                initial={{ scale: 0 }} animate={{ scale: 1 }}
                className="flex items-center gap-1 bg-pink-100 text-pink-600 px-1.5 sm:px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-black border border-pink-200"
              >
                <Zap className="w-3 h-3" /> {combo}x COMBO
              </motion.div>
            )}
          </div>
        </div>
        <div className="flex gap-2 sm:gap-3">
          <div className="flex flex-col items-center bg-white/80 backdrop-blur-sm px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl shadow-sm border border-slate-200">
            <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-wider">Score</span>
            <motion.span 
              key={score}
              initial={{ scale: 1.2, color: '#0ea5e9' }}
              animate={{ scale: 1, color: '#334155' }}
              className="text-lg sm:text-xl font-black text-slate-700"
            >
              {score}
            </motion.span>
          </div>
        </div>
      </div>

      {/* Game Board */}
      <div className="relative w-full max-w-[400px] sm:max-w-[450px] md:max-w-[500px] z-10">
        <div 
          ref={gridRef}
          className={`grid grid-cols-10 gap-[2px] sm:gap-1 bg-white/60 backdrop-blur-md p-1.5 sm:p-2 rounded-2xl shadow-lg border border-white/50 aspect-square ${shake ? 'animate-shake' : ''}`}
        >
          {grid.map((row, y) => 
            row.map((cell, x) => {
              const isClearing = clearingCells.some(c => c.x === x && c.y === y);
              
              let previewColor = null;
              if (hoverPos && dragState) {
                const shape = dragState.shape;
                const dx = x - hoverPos.x;
                const dy = y - hoverPos.y;
                if (dx >= 0 && dx < shape.m[0].length && dy >= 0 && dy < shape.m.length) {
                  if (shape.m[dy][dx]) previewColor = shape.c;
                }
              }
              
              return (
                <motion.div
                  key={`${x}-${y}`}
                  className={`grid-cell w-full h-full rounded-sm transition-colors duration-150 ${
                    cell ? `bg-gradient-to-br ${cell} block-shadow` :
                    previewColor ? `bg-gradient-to-br ${previewColor} opacity-50 block-shadow scale-95` :
                    'bg-slate-200/50'
                  }`}
                  animate={isClearing ? { scale: 0, opacity: 0, rotate: 15 } : { scale: 1, opacity: 1, rotate: 0 }}
                  transition={{ duration: 0.25, ease: "backIn" }}
                />
              );
            })
          )}
        </div>

        {/* Game Over Overlay */}
        <AnimatePresence>
          {gameOver && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="absolute inset-0 bg-white/90 backdrop-blur-sm flex flex-col items-center justify-center rounded-2xl z-20 border border-slate-200 shadow-xl"
            >
              <h2 className="text-4xl font-black text-slate-800 mb-2">Out of Moves!</h2>
              <p className="text-lg text-slate-600 mb-2 font-bold">Final Score: <span className="text-sky-500">{score}</span></p>
              {score >= highScore && score > 0 && (
                <p className="text-sm text-pink-500 font-black mb-6 animate-pulse">NEW HIGH SCORE!</p>
              )}
              <button
                onClick={resetGame}
                className="flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-sky-400 to-blue-500 hover:from-sky-500 hover:to-blue-600 text-white font-black rounded-full shadow-lg hover:shadow-xl transition-all hover:-translate-y-1 active:translate-y-0"
              >
                <RotateCcw className="w-5 h-5" />
                PLAY AGAIN
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Hand / Shapes */}
      <div className="w-full max-w-[400px] sm:max-w-[450px] md:max-w-[500px] flex justify-between items-center mt-6 sm:mt-8 px-1 sm:px-2 h-20 sm:h-24 z-10">
        {hand.map((shape, i) => (
          <div key={i} className="flex-1 h-full flex items-center justify-center">
            {shape && (
              <motion.div
                animate={{ y: [0, -4, 0] }}
                transition={{ repeat: Infinity, duration: 2, delay: i * 0.2 }}
                onPointerDown={(e) => handlePointerDown(e, i)}
                className="cursor-grab active:cursor-grabbing touch-none"
                style={{ opacity: dragState?.shapeIndex === i ? 0.3 : 1 }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${shape.m[0].length}, clamp(12px, 4vw, 20px))`,
                    gridTemplateRows: `repeat(${shape.m.length}, clamp(12px, 4vw, 20px))`,
                    gap: '2px'
                  }}
                >
                  {shape.m.map((row, y) =>
                    row.map((val, x) => (
                      <div
                        key={`${x}-${y}`}
                        className={`${val ? `bg-gradient-to-br ${shape.c} block-shadow rounded-sm` : ''}`}
                      />
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </div>
        ))}
      </div>

      {/* Floating Drag Shape */}
      {dragState && cellSize > 0 && (
        <div
          className="fixed pointer-events-none z-50"
          style={{
            left: dragState.x,
            top: dragState.y,
            transform: `translate(-50%, calc(-100% - 40px))`,
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${dragState.shape.m[0].length}, ${cellSize}px)`,
              gridTemplateRows: `repeat(${dragState.shape.m.length}, ${cellSize}px)`,
              gap: window.innerWidth < 640 ? '2px' : '4px'
            }}
          >
            {dragState.shape.m.map((row, y) =>
              row.map((val, x) => (
                <div
                  key={`${x}-${y}`}
                  className={`${val ? `bg-gradient-to-br ${dragState.shape.c} block-shadow rounded-sm` : ''}`}
                />
              ))
            )}
          </div>
        </div>
      )}

    </div>
  );
}
