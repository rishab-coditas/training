import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ROLES } from '@vr/shared';
import HomePage from './page';

describe('client toolchain', () => {
  it('renders a React component in jsdom with jest-dom matchers', () => {
    render(<HomePage />);
    expect(screen.getByRole('heading', { name: 'Visitor Registry' })).toBeInTheDocument();
  });

  it('resolves the shared workspace package', () => {
    expect(ROLES).toContain('RECEPTION');
  });
});
