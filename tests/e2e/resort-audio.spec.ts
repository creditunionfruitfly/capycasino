import { writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

import { desktopCaptureViewport, enterResort } from './guest.ts';

test.describe.configure({ timeout: 150_000 });

interface Meter { rms: number; state?: AudioContextState }
declare global { interface Window { readResortMeter(): Meter; audioFailureDetails(): unknown; recordPreview(): Promise<void>; previewPeak(): Promise<number> } }

async function observeOutput(page: Page) {
  await page.addInitScript(() => {
    let meter: AnalyserNode | undefined;
    let master: AudioNode;
    let music: GainNode | undefined, musicMeter: AnalyserNode | undefined;
    const gainEdges = new Map<GainNode, GainNode>();
    window.recordPreview = () => new Promise<void>(ready => {
      const context = master.context as AudioContext;
      // Read uncompressed speaker samples. A lossy recorder can add its own transients.
      const tap = context.createScriptProcessor(1024, 1, 1);
      let peak = 0;
      tap.onaudioprocess = event => {
        for (const sample of event.inputBuffer.getChannelData(0)) peak = Math.max(peak,Math.abs(sample));
        ready();
      };
      master.connect(tap);
      tap.connect(context.destination); // The test node's output buffer is silent.
      window.previewPeak = async () => {
        await new Promise(resolve => setTimeout(resolve,400));
        master.disconnect(tap);
        tap.disconnect();
        return peak;
      };
    });
    // Tap the real mix immediately before the speakers. Preserve its destination connection.
    AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
      apply(connect, source: AudioNode, args) {
        if (!meter && source instanceof GainNode && args[0] instanceof GainNode) gainEdges.set(source, args[0]);
        if (!meter && args[0] instanceof AudioDestinationNode) {
          master = source;
          meter = source.context.createAnalyser();
          Reflect.apply(connect, source, [meter]);
          // The music bus reaches master through the ducking gain.
          music = [...gainEdges.keys()].find(bus => gainEdges.get(gainEdges.get(bus)!) === master);
          if (music) {
            musicMeter = source.context.createAnalyser();
            Reflect.apply(connect, music, [musicMeter]);
          }
          gainEdges.clear();
        }
        return Reflect.apply(connect, source, args);
      },
    });
    function sample(node: AnalyserNode): number {
      const data = new Float32Array(node.fftSize);
      node.getFloatTimeDomainData(data);
      return Math.sqrt(data.reduce((sum, s) => sum + s*s, 0) / data.length);
    }
    window.readResortMeter = () => meter ? { state: meter.context.state, rms: sample(meter) } : { rms: 0 };
    function persistedLevels() {
      try {
        return Object.fromEntries(Object.entries(localStorage).filter(([key]) => /:audio:(master|music|muted)$/.test(key)));
      } catch { return 'unavailable'; }
    }
    window.audioFailureDetails = () => ({
      cue: document.body.dataset.audioStats, visibility: document.visibilityState, time: meter?.context.currentTime,
      master: window.readResortMeter(), masterGain: master instanceof GainNode ? master.gain.value : null,
      musicRms: musicMeter && sample(musicMeter), musicGain: music?.gain.value,
      levels: ['master','music'].map(key => document.querySelector<HTMLInputElement>('#volume-' + key)?.value),
      muted: document.querySelector<HTMLInputElement>('#muted')?.checked, stored: persistedLevels(),
    });
  });
}
const rms = (page: Page) => page.evaluate(() => window.readResortMeter().rms);
const cueState = (page: Page) => page.evaluate(() => JSON.parse(document.body.dataset.audioStats!));
const expectCue = (page: Page, cue: string, timeout = 30_000) => expect.poll(async () => (await cueState(page)).cue, { timeout }).toBe(cue);
async function audible(page: Page) {
  try { await expect.poll(() => rms(page), { timeout: 20_000 }).toBeGreaterThan(0.001); }
  catch (error) {
    const details = await page.evaluate(() => window.audioFailureDetails()).catch(() => 'page unavailable');
    await test.info().attach('audio-signal', { body: JSON.stringify(details), contentType: 'application/json' });
    throw error;
  }
}

test('the first trusted gesture starts the actual resort score and a walk changes it on the next bar', async ({page, isMobile}, info) => {
  const requests: string[] = [];
  page.on('request', req => { if (req.url().includes('/assets/audio/')) requests.push(req.url()); });
  await observeOutput(page);
  await page.goto('?stats=1');
  const menu = page.getByRole('button', {name:'Menu',exact:true});
  const field = page.getByLabel('Name your capybara');
  await expect(field).toBeVisible({timeout:45_000});
  await page.dispatchEvent('#view','keydown',{key:'w',code:'KeyW'});
  await page.dispatchEvent('#view','pointerup',{button:0,isPrimary:true,pointerType:'touch'});
  expect(await page.evaluate(() => window.readResortMeter())).toEqual({rms:0});
  expect(requests).toEqual([]);
  if (isMobile) await field.tap();
  else await field.press('w');
  await expectCue(page,'menu',60_000);
  await audible(page);
  await enterResort(page);
  await expectCue(page,'grand_lobby');
  await audible(page);
  const lobby = await cueState(page);
  expect(lobby.mode).toBe('midi');
  const lobbyRms = await rms(page);
  await menu.click();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  await expect.poll(() => page.evaluate(() => window.readResortMeter().state)).toBe('suspended');
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  await audible(page);
  await page.getByRole('button',{name:'Return',exact:true}).click();

  // Trot diagonally from the lobby to the sportsbook entrance.
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await page.keyboard.down('d');
  try {
    await expect(page.locator('#current-zone')).toHaveText('Sportsbook and Racebook', {timeout:60_000});
  } finally {
    await page.keyboard.up('d');
    await page.keyboard.up('w');
    await page.keyboard.up('Shift');
  }
  await expectCue(page,'sportsbook');
  await audible(page);
  const sports = await cueState(page);
  const bars = (sports.startedAt - lobby.startedAt) / lobby.barSeconds;
  expect(bars).toBeGreaterThan(0);
  expect(Math.abs(bars - Math.round(bars)) * lobby.barSeconds).toBeLessThan(0.04);
  expect(sports.fadingUntil).toBeGreaterThan(sports.startedAt);
  await menu.click();
  await page.getByRole('button',{name:'Return to title'}).click();
  await expectCue(page,'menu');
  await audible(page);
  const music = requests.map(url => new URL(url).pathname).filter(path => path.includes('/music/'));
  for (const path of music) expect(path).toMatch(/\/(grand_lobby|sportsbook|menu)\.(mid|webm|m4a)$/);
  await writeFile(info.outputPath('playback.json'), JSON.stringify({lobbyRms,lobby,sports,title:await cueState(page),requests},null,2));
});

test('mix controls change speaker output, persist across reload and synchronize open tabs', async ({page, context, isMobile}, info) => {
  // Three cold renderer/audio starts and a peer tab share the software-WebGL runner.
  test.setTimeout(240_000);
  // Retain the full-height mixer while cutting pixel readback on the software renderer.
  if (!isMobile) await page.setViewportSize({ ...desktopCaptureViewport, height: 720 });
  const {channel} = await (await page.request.get('version.json')).json();
  const runKey = `capycasino:${channel}:run`;
  const futureSave = JSON.stringify({schemaVersion:9, seed:'a-future-run'});
  if (isMobile) {
    // Exercise the existing localStorage fallback and protect a run written by a newer build.
    await context.addInitScript(({channel,runKey,futureSave}) => {
      localStorage.setItem(`capycasino:${channel}:fallback`,'1');
      if (!localStorage.getItem(runKey)) localStorage.setItem(runKey,futureSave);
    }, {channel, runKey, futureSave});
  }
  await observeOutput(page);
  await page.goto('?stats=1');
  await enterResort(page);
  const menu = page.getByRole('button',{name:'Menu',exact:true});
  await menu.click({timeout:45_000});
  const master = page.getByRole('slider',{name:'Master',exact:true});
  const bgm = page.getByRole('slider',{name:'BGM',exact:true});
  const sfx = page.getByRole('slider',{name:'SFX',exact:true});
  await expectCue(page, 'grand_lobby', 60_000);
  await audible(page);
  await page.locator('#guide').screenshot({path:info.outputPath('audio-settings.png')});
  await master.press('Home');
  await expect.poll(() => rms(page)).toBe(0);
  await master.press('End');
  await page.reload();
  await enterResort(page);
  await menu.click({timeout:45_000});
  await expect(master).toHaveValue('100');
  await expectCue(page, 'grand_lobby', 60_000);
  await audible(page);
  await bgm.press('Home');
  await expect.poll(() => rms(page)).toBe(0);
  const preview = page.getByRole('button',{name:'Preview SFX'});
  // Check the silent setting before the first audible chip so a prior transient cannot enter this capture.
  await sfx.press('Home');
  await page.evaluate(() => window.recordPreview());
  await preview.click();
  await expect(page.getByText('[chip clack]',{exact:true})).toBeVisible();
  const silentPeak = await page.evaluate(() => window.previewPeak());
  expect(silentPeak).toBeLessThan(0.001);
  await sfx.press('End');
  await page.evaluate(() => window.recordPreview());
  await preview.click();
  const previewPeak = await page.evaluate(() => window.previewPeak());
  expect(previewPeak).toBeGreaterThan(0.01);
  await sfx.press('Home');
  await bgm.press('End');
  await audible(page);
  const mute = page.getByLabel('Mute all audio');
  await mute.check();
  await expect.poll(() => rms(page)).toBe(0);
  await page.getByText('More audio options',{exact:true}).click();
  await page.getByLabel('Mono audio').check();
  for (const name of ['Voices','Ambience','Interface']) await expect(page.getByRole('slider',{name,exact:true})).toBeVisible();
  await page.locator('#guide').screenshot({path:info.outputPath('mix-controls.png')});
  await page.reload();
  await enterResort(page);
  await menu.click({timeout:45_000});
  await expect(mute).toBeChecked();
  await expect(sfx).toHaveValue('0');
  await page.getByText('More audio options',{exact:true}).click();
  await expect(page.getByLabel('Mono audio')).toBeChecked();
  await expectCue(page, 'grand_lobby', 60_000);
  await expect.poll(() => page.evaluate(() => window.readResortMeter().state)).toBe('running');
  expect(await rms(page)).toBe(0);
  const other = await context.newPage();
  try {
    if (!isMobile) await other.setViewportSize(desktopCaptureViewport);
    await other.goto('./');
    await enterResort(other);
    await other.getByRole('button',{name:'Menu',exact:true}).click({timeout:45_000});
    await expect(other.getByLabel('Mute all audio')).toBeChecked();
    await other.getByLabel('Mute all audio').uncheck();
    await expect(mute).not.toBeChecked();
    await page.bringToFront();
    await audible(page);
  } finally { await other.close(); }
  if (isMobile) {
    await expect(page.locator('body')).toHaveAttribute('data-save-status','future');
    expect(await page.evaluate(key => localStorage.getItem(key),runKey)).toBe(futureSave);
  }
  await writeFile(info.outputPath('mix-levels.json'),JSON.stringify({previewPeak,silentPeak},null,2));
});

test('a stalled synth startup plays the authored lobby render', async ({page, isMobile}) => {
  test.skip(isMobile, 'The worklet startup deadline is shared by both tiers.');
  await page.addInitScript(() => { Worklet.prototype.addModule = () => new Promise<void>(() => {}); });
  await observeOutput(page);
  await page.goto('?stats=1');
  await enterResort(page);
  await page.getByRole('button',{name:'Menu',exact:true}).click({timeout:45_000});
  await expectCue(page, 'grand_lobby', 45_000);
  expect(['opus', 'aac']).toContain((await cueState(page)).mode);
  await audible(page);
});

test('the resort remains playable with audio and storage unavailable', async ({page,isMobile}) => {
  test.skip(isMobile, 'The denial paths use the same browser APIs on both profiles.');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    for (const key of ['AudioContext','indexedDB','localStorage']) {
      Object.defineProperty(window,key,{get() { throw new DOMException('Unavailable','SecurityError'); }});
    }
  });
  await page.goto('./');
  await enterResort(page);
  await page.getByRole('button',{name:'Menu',exact:true}).click({timeout:45_000});
  await expect(page.locator('#save-notice')).toBeVisible();
  await page.getByRole('slider',{name:'BGM',exact:true}).press('Home');
  await expect(page.getByRole('slider',{name:'BGM',exact:true})).toHaveValue('0');
  await page.getByRole('button',{name:'Return',exact:true}).click();
  await expect(page.locator('#view')).toBeFocused();
  const start = await page.evaluate(() => Number(document.body.dataset.playTicks ?? 0));
  await page.waitForFunction(ticks => Number(document.body.dataset.playTicks) > ticks + 2,start);
  expect(errors).toEqual([]);
});
