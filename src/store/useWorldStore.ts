import { create } from 'zustand';
import type { SectorId } from '../config/sectors';

interface WorldUiState {
  selectedTicker: string | null;
  hoveredTicker: string | null;
  /** A district picked by clicking its park; only one of company or district is selected at a time. */
  selectedSector: SectorId | null;
  showLegend: boolean;
  /** Whether the bottom dock (player and lab) is open. Folded, it is a small bar with play and the time. */
  showDock: boolean;
  /** The lab panel, in the dock: forces any level, build stage, state or event on the selected company. */
  showLab: boolean;
  /** The flat map where companies and sectors are moved. */
  showMap: boolean;
  /** Whether sound is on; change it through `toggleSound`, which also starts the audio. */
  sound: boolean;
  /** A request for the camera to fly to a company; `nonce` changes on every request so asking twice flies twice. */
  focus: { ticker: string; nonce: number } | null;
  select: (ticker: string | null) => void;
  hover: (ticker: string | null) => void;
  selectSector: (id: SectorId | null) => void;
  setShowLegend: (on: boolean) => void;
  /** Folding the dock leaves the lab. */
  setShowDock: (on: boolean) => void;
  /** Opening the lab opens the dock. */
  setShowLab: (on: boolean) => void;
  setShowMap: (on: boolean) => void;
  setSound: (on: boolean) => void;
  flyTo: (ticker: string) => void;
}

export const useWorldStore = create<WorldUiState>((set) => ({
  selectedTicker: null,
  hoveredTicker: null,
  selectedSector: null,
  showLegend: false,
  showDock: false,
  showLab: false,
  showMap: false,
  sound: false,
  focus: null,
  select: (ticker) => set(ticker ? { selectedTicker: ticker, selectedSector: null } : { selectedTicker: null }),
  hover: (ticker) => set({ hoveredTicker: ticker }),
  selectSector: (id) => set(id ? { selectedSector: id, selectedTicker: null } : { selectedSector: null }),
  setShowLegend: (on) => set({ showLegend: on }),
  setShowDock: (on) => set(on ? { showDock: true } : { showDock: false, showLab: false }),
  setShowLab: (on) => set(on ? { showDock: true, showLab: true } : { showLab: false }),
  setShowMap: (on) => set({ showMap: on }),
  setSound: (on) => set({ sound: on }),
  flyTo: (ticker) => set((s) => ({ focus: { ticker, nonce: (s.focus?.nonce ?? 0) + 1 } })),
}));
