import React, { useRef, type ReactNode } from 'react';
import { Minus, Square, Copy, X } from 'lucide-react';
import type { DesktopWindowState } from '../types/wiki';

interface DesktopWindowProps {
  win: DesktopWindowState;
  isActive: boolean;
  icon?: ReactNode;
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
  onMinimize: (id: string) => void;
  onToggleMaximize: (id: string) => void;
  onMoveResize: (
    id: string,
    rect: { x: number; y: number; width: number; height: number }
  ) => void;
  dirty?: boolean;
  children: ReactNode;
}

export function DesktopWindow({
  win,
  isActive,
  icon,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onMoveResize,
  dirty = false,
  children,
}: DesktopWindowProps) {
  const dragState = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    mode: 'move' | 'resize';
  } | null>(null);

  if (win.minimized) return null;

  const handleTitlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (win.maximized) return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    onFocus(win.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
      origW: win.width,
      origH: win.height,
      mode: 'move',
    };
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (win.maximized) return;
    e.stopPropagation();
    onFocus(win.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
      origW: win.width,
      origH: win.height,
      mode: 'resize',
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragState.current;
    if (!state) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    const maxW = window.innerWidth;
    const maxH = window.innerHeight - 48; // Leave taskbar clear

    if (state.mode === 'move') {
      const nextX = Math.max(-state.origW + 120, Math.min(maxW - 120, state.origX + dx));
      const nextY = Math.max(0, Math.min(maxH - 40, state.origY + dy));
      onMoveResize(win.id, {
        x: nextX,
        y: nextY,
        width: state.origW,
        height: state.origH,
      });
    } else {
      const nextW = Math.max(420, Math.min(maxW - state.origX, state.origW + dx));
      const nextH = Math.max(320, Math.min(maxH - state.origY, state.origH + dy));
      onMoveResize(win.id, {
        x: state.origX,
        y: state.origY,
        width: nextW,
        height: nextH,
      });
    }
  };

  const handlePointerUp = () => {
    dragState.current = null;
  };

  const style: React.CSSProperties = win.maximized
    ? {
        top: 0,
        left: 0,
        width: '100%',
        height: 'calc(100% - 48px)',
        zIndex: win.zIndex,
      }
    : {
        top: win.y,
        left: win.x,
        width: win.width,
        height: win.height,
        zIndex: win.zIndex,
      };

  return (
    <section
      data-window-id={win.id}
      style={style}
      aria-label={win.title}
      onMouseDown={() => onFocus(win.id)}
      className={`fixed flex flex-col overflow-hidden border bg-white/95 text-slate-900 transition-shadow duration-150 dark:bg-slate-900/95 dark:text-slate-100 ${
        win.maximized
          ? 'os-window-frame-maximized border-b border-slate-200 dark:border-slate-800'
          : 'os-window-frame'
      } ${
        isActive
          ? 'border-sky-500/40 shadow-[0_24px_60px_-12px_rgba(2,6,23,0.65)] dark:border-sky-400/35'
          : 'border-slate-300/80 shadow-[0_14px_34px_-12px_rgba(2,6,23,0.45)] dark:border-slate-700/70'
      }`}
    >
      {/* Window Title Bar */}
      <div
        data-ctx-titlebar-id={win.id}
        onPointerDown={handleTitlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => onToggleMaximize(win.id)}
        className={`os-window-titlebar flex shrink-0 select-none items-center justify-between border-b px-3 ${
          isActive
            ? 'border-slate-200 bg-slate-100/95 dark:border-slate-800 dark:bg-slate-900'
            : 'border-slate-200/80 bg-slate-100/70 text-slate-600 dark:border-slate-800/80 dark:bg-slate-950/80 dark:text-slate-400'
        } ${win.maximized ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {icon && <span className="shrink-0 text-sky-600 dark:text-sky-400">{icon}</span>}
          <h2 className="truncate text-xs font-semibold tracking-tight">{win.title}</h2>
          {dirty && (
            <span
              title="Alterações não salvas"
              aria-label="Alterações não salvas"
              className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
            />
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="Minimizar"
            aria-label="Minimizar janela"
            onClick={() => onMinimize(win.id)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title={win.maximized ? 'Restaurar' : 'Maximizar'}
            aria-label={win.maximized ? 'Restaurar janela' : 'Maximizar janela'}
            onClick={() => onToggleMaximize(win.id)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            {win.maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
          </button>
          <button
            type="button"
            title={
              win.kind === 'console'
                ? 'Ocultar em segundo plano (processo promptw protegido)'
                : 'Fechar'
            }
            aria-label={
              win.kind === 'console'
                ? 'Ocultar janela do promptw em segundo plano'
                : 'Fechar janela'
            }
            onClick={() => onClose(win.id)}
            className={`flex h-7 w-7 items-center justify-center rounded-md text-slate-600 transition-colors dark:text-slate-400 ${
              win.kind === 'console'
                ? 'hover:bg-amber-500/20 hover:text-amber-600 dark:hover:bg-amber-500/20 dark:hover:text-amber-300'
                : 'hover:bg-rose-600 hover:text-white dark:hover:bg-rose-600 dark:hover:text-white'
            }`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Window Body */}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-white dark:bg-slate-950/60">
        {children}
      </div>

      {/* Resize Handle */}
      {!win.maximized && (
        <div
          onPointerDown={handleResizePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          aria-hidden="true"
          className="absolute right-0 bottom-0 h-4 w-4 cursor-nwse-resize"
        />
      )}
    </section>
  );
}
