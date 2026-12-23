import {test,expect} from '@playwright/test';
const state=page=>page.evaluate(()=>window.spaceDrift.getState());
// CI renders WebGL on the CPU. Wait for real movement, not a fixed number of frames.
const waitForSpeed=(page,speed)=>page.waitForFunction(min=>window.spaceDrift.getState().speed>min,speed,{timeout:45000});
test('manual driving, pause, recovery and four track selection',async({page})=>{
 if(process.env.CI)await page.setViewportSize({width:1152,height:720});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto('/');await expect(page.getByRole('button',{name:'ENTRAR NA ÓRBITA'})).toBeEnabled({timeout:30000});await page.waitForTimeout(4500);
 await page.locator('#quality').selectOption('low');await page.locator('#assistance').selectOption('off');await page.screenshot({path:'test-results/menu-desktop.png'});
 await page.getByRole('button',{name:'Como jogar'}).click();await expect(page.getByText('Domine o contraesterço.')).toBeVisible();await page.getByRole('button',{name:'ENTENDI. VAMOS DE LADO.'}).click();
 await expect(page.getByLabel('Autoacelerar')).toHaveCount(0);
 await page.getByRole('button',{name:'ENTRAR NA ÓRBITA'}).click();await page.waitForFunction(()=>window.spaceDrift.getState().mode==='playing');
 const initial=await state(page);expect(initial.roadWidth).toBe(33);expect(initial.carCount).toBe(3);expect(initial.assistance).toBe('off');expect(initial.guardrailSegments).toBeGreaterThan(0);expect(initial.grounded).toBe(true);await page.waitForTimeout(1200);expect((await state(page)).position).toEqual(initial.position);expect((await state(page)).speed).toBe(0);
 await page.keyboard.down('KeyW');await waitForSpeed(page,16);await page.keyboard.up('KeyW');const moving=await state(page);expect(moving.speed).toBeGreaterThan(5);expect(moving.distance).toBeGreaterThan(5);expect(moving.position.yaw).toBe(initial.position.yaw);expect(moving.rivals.every(r=>r.speed>0)).toBe(true);
 await page.keyboard.down('KeyD');await page.waitForFunction(yaw=>window.spaceDrift.getState().position.yaw<yaw-.01,initial.position.yaw,{timeout:15000});await page.keyboard.up('KeyD');expect((await state(page)).position.yaw).toBeLessThan(initial.position.yaw);
 await page.screenshot({path:'test-results/race-desktop.png'});await page.keyboard.press('Escape');await expect(page.getByText('Corrida pausada.')).toBeVisible();const paused=await state(page);await page.waitForTimeout(500);expect((await state(page)).position).toEqual(paused.position);
 await page.getByRole('button',{name:'CONTINUAR',exact:true}).click();await page.keyboard.press('KeyR');expect((await state(page)).speed).toBe(0);expect((await state(page)).mode).toBe('playing');
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'ESCOLHER OUTRA PISTA'}).click();
 for(const name of ['Serra de Barro','Costa Pastel','Caldeira Neon']){await page.getByRole('button',{name:new RegExp(name+',')}).click();await expect(page.getByRole('button',{name:'ENTRAR NA ÓRBITA'})).toBeEnabled();await page.waitForTimeout(400);await page.screenshot({path:`test-results/${name.replaceAll(' ','-')}.png`});}
 expect(errors).toEqual([]);
});
test('mobile layout and held pedal are manual too',async({browser,baseURL})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(baseURL);await expect(page.getByRole('button',{name:'ENTRAR NA ÓRBITA'})).toBeEnabled({timeout:30000});await page.waitForTimeout(1100);await page.locator('#quality').selectOption('low');await page.screenshot({path:'test-results/menu-mobile.png'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('button',{name:'ENTRAR NA ÓRBITA'}).tap();await page.waitForFunction(()=>window.spaceDrift.getState().mode==='playing');expect((await state(page)).speed).toBe(0);expect((await state(page)).assistance).toBe('light');expect((await state(page)).carCount).toBe(3);
 const pedal=page.getByRole('button',{name:'Acelerar',exact:true});await expect(pedal).toBeVisible();const box=await pedal.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await waitForSpeed(page,12);await page.mouse.up();expect((await state(page)).speed).toBeGreaterThan(3);
 await page.screenshot({path:'test-results/race-mobile.png'});await page.getByRole('button',{name:'Pausar corrida'}).tap();await expect(page.getByText('Corrida pausada.')).toBeVisible();expect(errors).toEqual([]);await context.close();
});
