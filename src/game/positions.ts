import { Player, Position, SubPosition } from './types';

export const SUB_POS_NAMES: Record<SubPosition, string> = {
  KL: 'Kaleci',
  SLB: 'Sol Bek',
  STP: 'Stoper',
  SĞB: 'Sağ Bek',
  MDO: 'Defansif Orta Saha',
  MO: 'Merkez Orta Saha',
  MOO: 'Ofansif Orta Saha',
  SLO: 'Sol Orta Saha',
  SĞO: 'Sağ Orta Saha',
  SLK: 'Sol Kanat',
  SĞK: 'Sağ Kanat',
  SNT: 'Santrafor',
};

const DEFAULT_ROLES: Record<Position, SubPosition[]> = {
  KL: ['KL', 'KL', 'KL'],
  DEF: ['STP', 'STP', 'SLB', 'SĞB', 'STP', 'SLB', 'SĞB'],
  OS: ['MDO', 'MO', 'MOO', 'SLO', 'SĞO', 'MO', 'MDO'],
  FV: ['SNT', 'SLK', 'SĞK', 'SNT', 'SLK'],
};

export function defaultRoleFor(pos: Position, index: number): SubPosition {
  const list = DEFAULT_ROLES[pos];
  return list[index % list.length];
}

export function playerRole(p: Pick<Player, 'pos' | 'role'>): SubPosition {
  return p.role ?? DEFAULT_ROLES[p.pos][0];
}

export function playerRoleFull(p: Pick<Player, 'pos' | 'role'>): string {
  const r = playerRole(p);
  return `${r} · ${SUB_POS_NAMES[r]}`;
}
