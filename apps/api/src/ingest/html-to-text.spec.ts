import { htmlToText } from './html-to-text.js';

describe('htmlToText', () => {
  it('keeps the structure readable', () => {
    const html =
      '<h3>About you</h3><p>You know <b>React</b> &amp; CSS.<br>Remote.</p><ul><li>One</li><li>Two</li></ul>';
    expect(htmlToText(html)).toBe('About you\n\nYou know React & CSS.\nRemote.\n\n- One\n- Two');
  });

  it('removes scripts, styles, images and event handlers', () => {
    const html =
      '<script>alert(1)</script><style>p{color:red}</style><img src=x onerror="alert(2)"><p onclick="alert(3)">Hi</p>';
    expect(htmlToText(html)).toBe('Hi');
  });

  it('keeps the text of a link but not its address', () => {
    expect(htmlToText('<a href="javascript:alert(1)">Our site</a>')).toBe('Our site');
  });

  it('leaves escaped markup as harmless text', () => {
    expect(htmlToText('<p>Write &lt;div&gt; tags</p>')).toBe('Write <div> tags');
  });

  it('survives broken HTML', () => {
    expect(htmlToText('<p>Open <b>bold<script>alert(1)')).toBe('Open bold');
  });

  it('does not wrap long lines', () => {
    const line = 'word '.repeat(60).trim();
    expect(htmlToText(`<p>${line}</p>`)).toBe(line);
  });
});
