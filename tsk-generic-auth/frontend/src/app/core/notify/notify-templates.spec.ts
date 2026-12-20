import { apiErrorHtml, apiErrorView, codesHtml, escapeHtml } from './notify-templates';

describe('notify templates', () => {
  it('escapes HTML special characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#039;&amp;&#039;&lt;/a&gt;');
  });

  it('escapes backup codes', () => {
    expect(codesHtml(['<b>1</b>'])).toContain('&lt;b&gt;1&lt;/b&gt;');
  });

  it('builds the error view without secrets', () => {
    const err = { status: 400, error: { message: 'Bad', accessToken: 'SECRET', errors: { email: 'taken' } } };
    const view = apiErrorView(err);
    expect(view.status).toBe('400');
    expect(view.copyText).not.toContain('SECRET');
    expect(apiErrorHtml(err)).toContain('taken');
  });

  it('lists password policy violations', () => {
    const err = {
      status: 400,
      error: { message: 'weak', violations: [{ code: 'PASSWORD_TOO_SHORT', message: 'Password must be at least 8 characters' }] }
    };
    const html = apiErrorHtml(err);
    expect(html).toContain('Password policy');
    expect(html).toContain('PASSWORD_TOO_SHORT');
  });
});
