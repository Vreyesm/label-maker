const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');

(async () => {
  const browser = await chromium.launch();
  try {
    const images=await browser.newPage({viewport:{width:390,height:844}});
    await images.goto(pathToFileURL(resolve('dist/index.html')).href);
    const src=await images.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.width=24;canvas.height=12;
      canvas.getContext('2d').fillRect(0,0,24,12);
      return canvas.toDataURL();
    });
    const chooser=images.waitForEvent('filechooser');
    await images.click('#add-image');
    const file={name:'logo.png',mimeType:'image/png',buffer:Buffer.from(src.split(',')[1],'base64')};
    await (await chooser).setFiles(file);
    const logos=images.locator('#board image');
    await logos.first().waitFor();
    assert(await images.evaluate(()=>{
      const e=state.elements.at(-1);
      return e.id===selected && e.w===2*e.h && e.x*2+e.w===state.w && e.y*2+e.h===state.h;
    }));
    await images.click('#undo');
    assert.equal(await logos.count(),0);
    await images.click('#redo');
    await images.reload();
    assert.equal(await logos.first().getAttribute('href'),src);
    assert(await images.evaluate(src=>svgDoc().includes(src)&&currentPrintJob().html.includes(src),src));
    await images.setViewportSize({width:1366,height:900});
    for(const kind of ['drop','paste']){
      const count=await logos.count();
      await images.evaluate(async ({src,kind})=>{
        const data=new DataTransfer();
        data.items.add(new File([await (await fetch(src)).blob()],'logo.png',{type:'image/png'}));
        document.querySelector('#board').dispatchEvent(kind==='drop'
          ?new DragEvent(kind,{bubbles:true,dataTransfer:data})
          :new ClipboardEvent(kind,{bubbles:true,clipboardData:data}));
      },{src,kind});
      await logos.nth(count).waitFor();
    }
    await images.evaluate(async src=>{
      const blob=await (await fetch(src)).blob();
      const event=new ClipboardEvent('paste',{bubbles:true,cancelable:true});
      Object.defineProperty(event,'clipboardData',{value:{files:[],items:[
        {kind:'file',type:'image/png',getAsFile:()=>new File([blob],'logo.png',{type:'image/png'})}
      ]}});
      document.querySelector('#board').dispatchEvent(event);
      if(!event.defaultPrevented)throw Error('Expected clipboard item to be handled');
    },src);
    await logos.nth(3).waitFor();

    await images.context().grantPermissions(['clipboard-read','clipboard-write']);
    await images.evaluate(async src=>{
      const blob=await (await fetch(src)).blob();
      await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
      const text=state.elements.find(e=>e.type==='text');
      selected=text.id;
      render();
    },src);
    await images.locator('#paste-image').press('Enter');
    await logos.nth(4).waitFor();
    assert.equal(await images.locator('#board .inline-text').count(),0);

    await images.locator('#docname').focus();
    await images.keyboard.press('Control+v');
    assert.equal(await logos.count(),5);
    await images.locator('#docname').blur();
    await images.keyboard.press('Control+v');
    await logos.nth(5).waitFor();

    await images.setViewportSize({width:390,height:844});
    await images.click('[data-tab="elements"]');
    await images.click('[data-add="paste-image"]');
    await logos.nth(6).waitFor();
    assert.equal(await images.locator('#mobile-panel').evaluate(panel=>panel.open),false);

    await images.evaluate(()=>navigator.clipboard.writeText('Texto sin imagen'));
    await images.click('#paste-image');
    await images.getByText('Copia primero una imagen PNG, JPG o WebP.').waitFor();
    assert.equal(await logos.count(),7);
    await images.evaluate(()=>{navigator.clipboard.read=async()=>{throw new DOMException('Denied','NotAllowedError')}});
    await images.click('#paste-image');
    await images.getByText('No se pudo acceder a la imagen del portapapeles.',{exact:false}).waitFor();
    assert.equal(await logos.count(),7);
    await images.evaluate(()=>{delete navigator.clipboard.read});

    const invalidChooser=images.waitForEvent('filechooser');
    await images.click('#add-image');
    await (await invalidChooser).setFiles({...file,buffer:Buffer.from('invalid')});
    await images.getByText('No se pudo abrir la imagen.',{exact:false}).waitFor();
    assert.equal(await logos.count(),7);
    await images.evaluate(()=>setTab('templates'));
    // Start a new design in the same event loop turn, before FileReader finishes.
    images.on('dialog',dialog=>dialog.accept());
    await images.evaluate(async src=>{
      const file=new File([await (await fetch(src)).blob()],'pending.png',{type:'image/png'});
      const previous=state;
      insertImage(file);
      document.querySelector('#blank').click();
      if(state===previous||state.elements.length)throw Error('Expected a separate blank design');
    },src);
    await images.close();
    console.log('PASS image picker, undo, persistence, SVG, print, drop, keyboard paste and clipboard buttons');

    const mixed=await browser.newPage({viewport:{width:1366,height:900}});
    await mixed.goto(pathToFileURL(resolve('dist/index.html')).href);
    await mixed.evaluate(()=>{
      const e=el('text',5,5,75,18,'Uno Dos Tres');
      state.elements=[e];
      selected=e.id;
      render();
    });
    await mixed.click('#edit-canvas');
    const inline=mixed.locator('#board .inline-text');
    const spans=inline.locator('span');
    assert.equal(await inline.evaluate(editor=>getComputedStyle(editor).fontFamily),'Arial');
    await inline.press('Home');
    for(let i=0;i<3;i++)await inline.press('Shift+ArrowRight');
    await inline.press('Tab');
    const typeface=mixed.locator('#text-font');
    assert(await typeface.evaluate(select=>select===document.activeElement));
    await typeface.selectOption('Arial Black');
    const hex=mixed.locator('#text-hex');
    await hex.fill('#182C21');
    await hex.press('Enter');
    const runs=mixed.locator('#board tspan');
    assert.equal(await spans.first().textContent(),'Uno');
    assert.equal(await spans.first().evaluate(span=>getComputedStyle(span).color),'rgb(24, 44, 33)');
    assert.match(await spans.first().evaluate(span=>getComputedStyle(span).fontFamily),/^"?Arial Black/);
    assert(await spans.first().isVisible());

    await inline.focus();
    await inline.press('End');
    for(let i=0;i<4;i++)await inline.press('Shift+ArrowLeft');
    await typeface.click();
    await typeface.selectOption('Ink Free');
    await mixed.locator('#text-ink').fill('#ba2020');
    await inline.focus();
    assert(await inline.evaluate(editor=>editor===document.activeElement));
    assert.deepEqual(await spans.allTextContents(),['Uno','Tres']);
    assert.match(await spans.first().evaluate(span=>getComputedStyle(span).fontFamily),/^"?Arial Black/);
    assert.match(await spans.last().evaluate(span=>getComputedStyle(span).fontFamily),/^"?Ink Free/);
    assert.equal(await spans.last().evaluate(span=>getComputedStyle(span).color),'rgb(186, 32, 32)');
    await inline.press('End');
    await inline.press('!');
    const ime=await mixed.context().newCDPSession(mixed);
    await ime.send('Input.imeSetComposition',{text:'ni',selectionStart:2,selectionEnd:2});
    await ime.send('Input.insertText',{text:'你'});
    assert.equal(await spans.last().textContent(),'Tres!你');
    await inline.press('Control+z');
    assert.equal(await spans.last().textContent(),'Tres!');
    await ime.detach();
    await inline.press('Control+Enter');
    assert.equal(await runs.last().textContent(),'Tres!');
    await mixed.click('#undo');
    assert.equal(await runs.last().textContent(),'Tres');
    await mixed.click('#redo');
    assert.equal(await runs.last().textContent(),'Tres!');
    await mixed.reload();
    assert.deepEqual(await runs.allTextContents(),['Uno','Tres!']);
    const mixedOutput=await mixed.evaluate(()=>{
      const doc=validate(JSON.parse(JSON.stringify(state)));
      return {svg:svgDoc(doc),print:buildPrintJob(doc,[{}],1).html};
    });
    assert.match(mixedOutput.svg,/fill="#182c21">Uno/);
    assert.match(mixedOutput.print,/fill="#ba2020">Tres!/);
    await mixed.locator('#board .element').click();
    await mixed.click('#edit-canvas');
    await inline.press('Home');
    for(let i=0;i<3;i++)await inline.press('Shift+ArrowRight');
    await inline.press('Delete');
    await inline.press('Control+z');
    await inline.press('Control+Shift+z');
    await inline.press('Control+z');
    await inline.press('Control+Enter');
    assert.equal(await runs.first().textContent(),'Uno');
    assert.equal(await runs.first().getAttribute('fill'),'#182c21');

    await mixed.click('#edit-canvas');
    await inline.press('Home');
    for(let i=0;i<3;i++)await inline.press('Shift+ArrowRight');
    await hex.fill('#004422');
    await mixed.click('#text-bold');
    assert.equal(await runs.first().getAttribute('fill'),'#004422');
    assert.equal(await mixed.locator('#text-bold').getAttribute('aria-pressed'),'true');

    await mixed.setViewportSize({width:390,height:844});
    await mixed.locator('#board .element').click();
    await mixed.locator('#mobile-edit').click();
    await inline.press('Home');
    for(let i=0;i<3;i++)await inline.press('Shift+ArrowRight');
    await hex.fill('#005577');
    await mixed.locator('#mobile-edit').click();
    assert.equal(await runs.first().getAttribute('fill'),'#005577');
    await mixed.locator('#mobile-edit').click();
    assert.deepEqual(await spans.allTextContents(),['Uno','Tres!']);
    await inline.press('End');
    await inline.press('Enter');
    await inline.evaluate(editor=>{
      const data=new DataTransfer();
      data.setData('text/plain','Dos\nTres');
      data.setData('text/html','<b>No se debe insertar</b>');
      editor.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
    });
    assert.equal(await inline.textContent(),'Uno Dos Tres!\nDos\nTres');
    assert.equal(await inline.locator('b').count(),0);
    await inline.press('Control+Enter');
    assert.equal(await mixed.evaluate(()=>state.elements[0].text),'Uno Dos Tres!\nDos\nTres');
    await mixed.close();
    console.log('PASS mixed fonts and colors, editing, undo, save, SVG and print on desktop and mobile');

    const sizes=await browser.newPage({viewport:{width:1366,height:900}});
    await sizes.goto(pathToFileURL(resolve('dist/index.html')).href);
    sizes.on('dialog',dialog=>dialog.accept());
    await sizes.fill('#search','1001');
    await sizes.click('[data-template="adetec-1001"]');
    assert.equal(await sizes.inputValue('#size'),'70,335');
    assert(await sizes.isVisible('#spine-note'));
    const guides=sizes.locator('#board .spine-guides');
    assert(await guides.isVisible());
    assert.equal(await guides.locator('circle').getAttribute('cy'),'238');
    assert(await sizes.evaluate(()=>state.elements.every(e=>e.y+e.h<214)));
    assert(await sizes.evaluate(()=>!svgDoc().includes('spine-guides')&&!currentPrintJob().html.includes('spine-guides')));
    await sizes.click('[data-orientation="landscape"]');
    assert.equal(await guides.getAttribute('viewBox'),'0 0 335 70');
    assert.equal(await guides.locator('g').first().getAttribute('transform'),'translate(0 70) rotate(-90)');
    await sizes.click('[data-orientation="portrait"]');
    await sizes.uncheck('#spine-guides');
    assert(await guides.isHidden());
    await sizes.reload();
    assert(await guides.isHidden());
    await sizes.check('#spine-guides');
    assert(await guides.isVisible());
    await sizes.selectOption('#label-unit','cm');
    assert.equal(await sizes.inputValue('#height'),'33.5');
    assert(await sizes.evaluate(()=>currentPrintJob().previewSVG.includes('height="335mm"')));
    await sizes.click('#print');
    assert.match(await sizes.innerText('#print-summary'),/7 × 33,5 cm \(70 × 335 mm\)/);
    const previewBox=await sizes.locator('#print-preview > svg').boundingBox();
    assert(Math.abs(previewBox.width/previewBox.height-70/335)<0.001);
    await sizes.keyboard.press('Escape');
    // Check the actual PDF page boxes in points, allowing for Chromium rounding.
    async function checkPDF(page,width,height,count){
      const pdf=await page.pdf({preferCSSPageSize:true});
      const boxes=[...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
      assert.equal(boxes.length,count);
      for(const [,w,h] of boxes){
        assert(Math.abs(w-width*72/25.4)<1);
        assert(Math.abs(h-height*72/25.4)<1);
      }
    }
    await checkPDF(sizes,70,335,1);
    const printPage=await browser.newPage();
    await printPage.setContent(await sizes.evaluate(()=>printDocument(buildPrintJob(state,[{}],2))));
    await checkPDF(printPage,70,335,2);
    await sizes.fill('#width','40,25');
    await sizes.evaluate(()=>window.dispatchEvent(new Event('resize')));
    assert.equal(await sizes.inputValue('#width'),'40,25');
    await sizes.press('#width','Control+p');
    assert.equal(await sizes.getAttribute('#print-preview svg','width'),'402.5mm');
    await sizes.keyboard.press('Escape');
    await printPage.setContent(await sizes.evaluate(()=>printDocument(currentPrintJob())));
    await checkPDF(printPage,402.5,335,1);
    assert.equal(await guides.count(),0);
    await sizes.fill('#height','0.5');
    await sizes.press('#height','Tab');
    await sizes.reload();
    assert.equal(await sizes.inputValue('#label-unit'),'cm');
    await sizes.selectOption('#label-unit','mm');
    assert.equal(await sizes.inputValue('#width'),'402.5');
    assert.equal(await sizes.inputValue('#height'),'5');
    await sizes.fill('#height','-1');
    await sizes.press('#height','Tab');
    assert.equal(await sizes.inputValue('#height'),'5');
    await sizes.fill('#search','1001');
    const letterCard=sizes.locator('[data-template^="adetec-1001-carta"]');
    assert.equal(await letterCard.count(),1);
    assert.equal(await letterCard.locator('b').innerText(),'Lomo archivador en tamaño carta');
    await letterCard.click();
    const elements=await sizes.evaluate(()=>state.elements);
    const cuts=elements.filter(e=>e.type==='rect'&&e.w===70);
    assert.deepEqual(cuts.map(e=>e.h),[214,76]);
    assert(cuts[0].x+70<cuts[1].x);
    assert(elements.every(e=>cuts.some(c=>e.x>=c.x&&e.x+e.w<=c.x+c.w&&e.y>=c.y&&e.y+e.h<=c.y+c.h)));
    assert.equal(elements.filter(e=>e.type==='text').length,6);
    await printPage.setContent(await sizes.evaluate(()=>printDocument(currentPrintJob())));
    assert.equal(await printPage.locator('rect[width="70"]').count(),2);
    assert.equal(await printPage.locator('circle').count(),0);
    await checkPDF(printPage,215.9,279.4,1);

    await sizes.fill('#search','archivador tamaño carta');
    await sizes.getByRole('button',{name:/Lomo ancho para archivador tamaño carta/}).click();
    assert.equal(await sizes.inputValue('#size'),'70,290');
    assert.equal(await sizes.locator('#dimension').innerText(),'70 × 290 mm');
    assert(await sizes.isHidden('#spine-note'));
    await printPage.setContent(await sizes.evaluate(()=>printDocument(currentPrintJob())));
    assert.equal(await printPage.locator('svg text').count(),4);
    await checkPDF(printPage,70,290,1);
    await printPage.close();
    await sizes.close();

    // Add a real counter element and exercise configuration, persistence and print refresh.
    const counterPage=await browser.newPage({viewport:{width:1366,height:900}});
    await counterPage.clock.install({time:new Date('2026-01-02T03:04:00Z')});
    await counterPage.goto(pathToFileURL(resolve('dist/index.html')).href);
    await counterPage.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await counterPage.evaluate(()=>{state={name:'Correlativo',w:100,h:60,bg:'#ffffff',elements:[]};selected=null;render()});
    await counterPage.locator('[data-tab="elements"]').click();
    await counterPage.locator('[data-add="number"]').click();
    assert.equal(await counterPage.evaluate(()=>state.elements[0].text),'N.º {{numero}}');
    await counterPage.locator('#counter-start').fill('40');
    // Force a layout refresh between input and change without relying on frame timing.
    await counterPage.evaluate(()=>window.dispatchEvent(new Event('resize')));
    assert.equal(await counterPage.inputValue('#counter-start'),'40');
    assert.equal(await counterPage.evaluate(()=>counterStart(state)),1);
    await counterPage.locator('#counter-start').press('Tab');
    assert(await counterPage.locator('#board').innerText().then(text=>text.includes('0040')));
    await counterPage.fill('#counter-start','-1');
    await counterPage.press('#counter-start','Tab');
    assert.equal(await counterPage.inputValue('#counter-start'),'40');
    await counterPage.locator('#copies').fill('3');
    await counterPage.locator('#print').click();
    assert(await counterPage.locator('#print-preview').innerText().then(text=>text.includes('0040')));
    assert(await counterPage.evaluate(()=>['0040','0041','0042'].every(text=>currentPrintJob().html.includes(text))));
    await counterPage.locator('#printdialog .close').click();
    await counterPage.reload();
    assert.equal(await counterPage.locator('#counter-start').inputValue(),'40');
    assert.equal(await counterPage.evaluate(()=>state.counterStart),40);
    await counterPage.evaluate(()=>{state.elements[0].text='{{fecha}} {{hora}} {{numero}}';state.elements[0].w=90;state.elements[0].h=20;render()});
    await counterPage.locator('#counter-start').fill('75');
    // Printing via Ctrl+P must use the still-focused input, even before its change event.
    await counterPage.locator('#counter-start').press('Control+p');
    assert.equal(await counterPage.evaluate(()=>state.counterStart),75);
    const preview=await counterPage.locator('#print-preview').innerText();
    assert(preview.includes('02/01/2026 03:04 0075'),preview);
    await counterPage.clock.setSystemTime(new Date('2026-01-03T05:06:00Z'));
    await counterPage.evaluate(()=>{window.capturedPrintJob=null;launchPrint=job=>{window.capturedPrintJob=job}});
    await counterPage.locator('#confirm-print').click();
    assert(await counterPage.evaluate(()=>window.capturedPrintJob.html.includes('03/01/2026 05:06 0075')));
    assert(await counterPage.evaluate(()=>window.capturedPrintJob.previewSVG.includes('03/01/2026 05:06 0075')));
    assert.equal(await counterPage.evaluate(()=>state.elements[0].text),'{{fecha}} {{hora}} {{numero}}');
    await counterPage.close();
    console.log('PASS counter insertion, start configuration, per-label sequence, reload and dynamic print-time refresh');
    // Exercise actual pointer capture, guide overlays, cleanup and undo.
    const guidePage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await guidePage.goto(pathToFileURL(resolve('dist/index.html')).href);
    await guidePage.evaluate(() => {
      state = { name: 'Guías', w: 100, h: 60, bg: '#ffffff', elements: [el('rect', 10, 10, 20, 10)] };
      selected = null; history = []; future = []; fitScreen = false; fitWidth = false; zoom = 1; render();
    });
    await guidePage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const geometry = await guidePage.evaluate(() => {
      const board = $('#board').getBoundingClientRect();
      return { x: board.left, y: board.top, k: scale() };
    });
    const point = (x, y) => [geometry.x + x * geometry.k, geometry.y + y * geometry.k];
    await guidePage.mouse.move(...point(20, 15));
    await guidePage.mouse.down();
    await guidePage.mouse.move(...point(49.3, 29.3));
    assert.deepEqual(await guidePage.evaluate(() => [state.elements[0].x, state.elements[0].y]), [40, 25]);
    assert(await guidePage.locator('.alignment-guide').count() >= 2);
    assert.equal(await guidePage.locator('.alignment-guide').first().evaluate(node => getComputedStyle(node).pointerEvents), 'none');
    assert.equal(await guidePage.evaluate(() => svgDoc().includes('alignment-guide')), false);
    await guidePage.keyboard.down('Alt');
    await guidePage.mouse.move(...point(49.2, 29.2));
    assert.equal(await guidePage.locator('.alignment-guide').count(), 0);
    assert(await guidePage.evaluate(() => Math.abs(state.elements[0].x - 39.2) < .1));
    await guidePage.keyboard.up('Alt');
    await guidePage.mouse.move(...point(49.3, 29.3));
    await guidePage.mouse.up();
    assert.equal(await guidePage.locator('.alignment-guide').count(), 0);
    await guidePage.evaluate(() => stepHistory('undo'));
    assert.deepEqual(await guidePage.evaluate(() => [state.elements[0].x, state.elements[0].y]), [10, 10]);
    await guidePage.mouse.move(...point(20, 15));
    await guidePage.mouse.down();
    await guidePage.mouse.move(...point(49.3, 29.3));
    await guidePage.locator('.element').dispatchEvent('pointercancel');
    assert.equal(await guidePage.locator('.alignment-guide').count(), 0);
    await guidePage.mouse.up();
    await guidePage.close();
    for (const scenario of [
      { width: 1366, height: 600, touch: false, fraction: .55 },
      { width: 1280, height: 720, touch: false, fraction: .55 },
      { width: 390, height: 600, touch: true, fraction: .45 },
      { width: 844, height: 390, touch: true, fraction: .40 },
    ]) {
      const context = await browser.newContext({
        viewport: { width: scenario.width, height: scenario.height },
        hasTouch: scenario.touch, isMobile: scenario.touch,
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(pathToFileURL(resolve('dist/index.html')).href);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const sizes = await page.evaluate(() => {
        const area = document.querySelector('#canvas-area').getBoundingClientRect();
        return { width: area.width, height: area.height, bottom: area.bottom,
          pageWidth: document.documentElement.scrollWidth, viewport: innerHeight };
      });
      assert(sizes.height >= scenario.height * scenario.fraction, JSON.stringify({scenario,sizes}));
      assert(sizes.bottom <= scenario.height + 1, 'Canvas must stay inside the viewport');
      assert(sizes.pageWidth <= scenario.width + 1, 'Tool rows must not widen the page');
      if (scenario.touch) {
        assert(sizes.width >= scenario.width - 1, 'Phone canvas must keep the full width');
        await page.locator('#mobile-settings').click();
        assert(await page.locator('#mobile-panel').evaluate(panel => panel.open));
        await page.locator('#mobile-panel-close').click();
      }
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.evaluate(() => { state.elements = []; addElement('text'); });
      await page.locator('#text-font').selectOption('Arial Black');
      assert.equal(await page.locator('[data-prop="font"]').inputValue(), 'Arial Black');
      await page.locator('#text-font').selectOption('Ink Free');
      await page.locator('#text-hex').fill('182C21');
      await page.locator('#text-hex').press('Enter');
      assert.equal(await page.locator('#board .inline-text').count(), 0);
      assert.equal(await page.locator('#text-ink').inputValue(), '#182c21');
      assert.match(await page.locator('#board [font-family]').getAttribute('font-family'), /^Ink Free,/);
      assert.equal(await page.locator('#board [font-family]').getAttribute('fill'), '#182c21');
      for (const selector of ['#text-bold', '#toolbar-fit-box', '#text-turn-right']) {
        const control = page.locator(selector);
        await control.click();
        const bounds = await page.locator(selector).boundingBox();
        const toolbar = await page.locator('#text-toolbar').boundingBox();
        assert(bounds.y >= toolbar.y && bounds.y + bounds.height <= toolbar.y + toolbar.height,
          'Toolbar buttons must remain fully visible inside the compact row');
      }
      assert.equal(await page.evaluate(() => state.elements[0].rotation), 90);
      if (scenario.touch) {
        const box = await page.locator('#text-turn-right').boundingBox();
        assert(box.height >= 40, 'Touch controls must remain large enough');
      }
      // Header +/- must delete the intended track with real mouse/touch events.
      await page.evaluate(() => {
        state = { name: 'Tabla', w: 100, h: 60, bg: '#ffffff', elements: [
          el('table', 10, 8, 72, 36, '', { rows: 3, cols: 3, header: false,
            cells: [['A1','B1','C1'], ['A2','B2','C2'], ['A3','B3','C3']],
            colSizes: [1,2,1], rowSizes: [1,2,1], rotation: 0 })
        ] };
        setCellFormat(state.elements[0], { row: 2, col: 2 }, 'color', '#ff0000');
        selected = state.elements[0].id; activeCell = null; history = []; future = [];
        fitWidth = true; fitScreen = false; zoom = 1; render(); persist();
      });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const original = await page.evaluate(() => JSON.stringify(state));
      const activate = async selector => {
        if (scenario.touch) await page.locator(selector).tap();
        else await page.locator(selector).click();
      };
      await activate('[data-table-action="delete-col"][data-index="1"]');
      assert.deepEqual(await page.evaluate(() => state.elements[0].cells[0]), ['A1','C1']);
      assert.equal(await page.evaluate(() => state.elements[0].w), 36);
      assert.equal(await page.evaluate(() => state.elements[0].cellFormats[2][1].color), '#ff0000');
      await page.evaluate(() => stepHistory('undo'));
      assert.equal(await page.evaluate(() => JSON.stringify(state)), original);
      await page.evaluate(() => stepHistory('redo'));
      assert.equal(await page.evaluate(() => state.elements[0].cols), 2);
      await page.evaluate(() => { stepHistory('undo'); selected = state.elements[0].id; render(); });
      await activate('[data-table-action="delete-row"][data-index="1"]');
      assert.deepEqual(await page.evaluate(() => state.elements[0].cells.map(row => row[0])), ['A1','A3']);
      assert.equal(await page.evaluate(() => state.elements[0].h), 18);
      assert.equal(await page.evaluate(() => state.elements[0].cellFormats[1][2].color), '#ff0000');
      await page.reload();
      assert.equal(await page.evaluate(() => state.elements[0].rows), 2);
      await page.evaluate(() => { selected = state.elements[0].id; state.elements[0].rotation = 90; render(); });
      await activate('[data-table-action="delete-col"][data-index="2"]');
      assert.equal(await page.evaluate(() => state.elements[0].cols), 2);
      assert.deepEqual(await page.evaluate(() => state.elements[0].cells[0]), ['A1','B1']);
      await page.evaluate(() => { resizeTable(state.elements[0],1,1); render(); });
      assert(await page.locator('[data-table-action="delete-col"]').isDisabled());
      assert(await page.locator('[data-table-action="delete-row"]').isDisabled());
      await activate('[data-table-action="insert-col"]');
      assert.equal(await page.evaluate(() => state.elements[0].cols), 2);
      if (!scenario.touch) {
        await page.locator('[data-table-action="delete-col"][data-index="1"]').focus();
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => state.elements[0].cols), 1);
      }
      assert(await page.evaluate(() => !buildPrintJob(state,[{}],1).html.includes('table-track-actions')));
      // At mobile fit width, ten columns are narrower than two side-by-side buttons.
      await page.evaluate(() => {
        const e=state.elements[0];resizeTable(e,3,10);e.rotation=0;e.x=0;e.y=0;e.w=100;e.h=36;
        e.colSizes=Array(10).fill(1);e.rowSizes=[1,1,1];e.cells=e.cells.map((row,r)=>row.map((_,c)=>r+':'+c));
        fitWidth=true;fitScreen=false;zoom=1;selected=e.id;render();
      });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      for(const action of ['delete-col','insert-col']){
        for(let index=0;index<10;index++){
          const control=page.locator('[data-table-action="'+action+'"][data-index="'+(action==='insert-col'?index+1:index)+'"]');
          assert(await control.evaluate(button=>{
            button.scrollIntoView({block:'nearest',inline:'nearest'});
            const box=button.getBoundingClientRect(),hit=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
            return box.width>0&&box.height>0&&(hit===button||button.contains(hit));
          }), 'Every narrow column action must keep its own click target: '+action+' '+index);
        }
      }
      await activate('[data-table-action="delete-col"][data-index="4"]');
      assert.deepEqual(await page.evaluate(()=>state.elements[0].cells[0]),['0:0','0:1','0:2','0:3','0:5','0:6','0:7','0:8','0:9']);
      await page.evaluate(()=>{selected=state.elements[0].id;state.elements[0].rotation=90;render()});
      assert(await page.locator('.table-row-head').first().evaluate(header=>{
        const h=header.getBoundingClientRect(),s=document.querySelector('#canvas-stage').getBoundingClientRect();
        return h.top>=s.top-1&&h.left>=s.left-1&&h.bottom<=s.bottom+1&&h.right<=s.right+1;
      }), 'Rotated row header must fit inside the editing stage');
      await activate('[data-table-action="delete-row"][data-index="0"]');
      assert.equal(await page.evaluate(()=>state.elements[0].cells[0][0]),'1:0');

      assert.deepEqual(errors, []);
      console.log('PASS compact layout', scenario.width, scenario.height, 'canvas height:', sizes.height);
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
