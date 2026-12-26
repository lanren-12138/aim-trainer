// 游戏主逻辑（骨架占位，由 Codex 实现）
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  getBest,
  getHistory,
  recordRun,
} from './storage.js';
import { createStats, recordShot, summarize } from './stats.js';

void [DEFAULT_SETTINGS, loadSettings, saveSettings, getBest, getHistory, recordRun, createStats, recordShot, summarize];
console.log('Aim Trainer skeleton booted');
