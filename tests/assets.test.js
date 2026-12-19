const Assets = require('../lib/assets');

describe('joined client files', () => {
  const a = Assets.build();

  it('serve the page with one script and one stylesheet, versioned', () => {
    expect(a.scripts.length).toBeGreaterThan(20);
    expect(a.page.match(/<script src=/g)).toHaveLength(1);
    expect(a.page).toContain(`<script src="/v/${Assets.VERSION}/app.js"></script>`);
    expect(a.page).toContain(`<link rel="stylesheet" href="/v/${Assets.VERSION}/app.css">`);
    expect(a.page).not.toMatch(/src="\/js\//);
  });

  it('keep every script, in the order of index.html', () => {
    let at = -1;
    for (const src of a.scripts) {
      const i = a.js.indexOf(`// ${src}\n`);
      expect(i).toBeGreaterThan(at);
      at = i;
    }
    expect(a.scripts[0]).toBe('/js/utils.js');
    expect(a.scripts[a.scripts.length - 1]).toBe('/js/backnav.js');
  });

  it('is valid JavaScript as a whole', () => {
    // compiles without running (vm.Script parses the whole source)
    expect(() => new (require('vm').Script)(a.js)).not.toThrow();
  });
});
