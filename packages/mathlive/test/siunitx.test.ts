import { describe, expect, it } from 'vitest';
import { siunitxLatex, SIUNITX_COMMANDS } from '../src/latex-commands/siunitx';
import {
  convertLatexToMarkup,
  validateLatex,
} from '../src/public/mathlive-ssr';

const printed = (command: string, ...args: string[]) =>
  siunitxLatex(SIUNITX_COMMANDS[command]!, args);

describe('siunitx', () => {
  it('reads quantities, numbers and units as they print', () => {
    expect(printed('\\SI', '10', '\\radian\\per\\second')).toBe(
      '{10\\,\\mathrm{rad}\\,\\mathrm{s}^{-1}}'
    );
    expect(printed('\\qty', '5', '\\per\\square\\kilo\\metre')).toBe(
      '{5\\,\\mathrm{km}^{-2}}'
    );
    expect(printed('\\num', '-12345.6e-3')).toBe('{-12\\,345.6\\times10^{-3}}');
    expect(printed('\\si', 'kg.m/s^2')).toBe(
      '{\\mathrm{kg}\\,\\mathrm{m}/\\mathrm{s}^2}'
    );
  });

  it('leaves a unit it does not know and the \\qty of physics as unknown commands', () => {
    expect(validateLatex('\\SI[per-mode=symbol]{10}{\\m}')).toEqual([]);
    expect(validateLatex('\\SI{10}{\\myunit}')).not.toEqual([]);
    expect(validateLatex('\\qty(x)')).toHaveLength(1);
    expect(convertLatexToMarkup('\\qty(x)')).toContain('ML__error');
  });
});
