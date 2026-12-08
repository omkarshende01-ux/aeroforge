import { describe, expect, it } from 'vitest';
import { WORKSPACE_NAVIGATION_ORDER } from './appNavigation';

describe('M8.8 workspace navigation contract', () => {
  it('keeps supported workspaces in the approved design workflow order', () => {
    expect([...WORKSPACE_NAVIGATION_ORDER]).toEqual(['mission', 'sizing', 'geometry', 'airfoils', 'aerodynamics', 'structural', 'constraints', 'mesh', 'vlm', 'performance']);
  });
});
