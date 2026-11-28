// Opt-in devnet transactions using a NEW, isolated, in-memory test keypair.
// Never reads a user's wallet, private key, seed phrase, or mainnet funds.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { Connection, Keypair, PublicKey, Transaction, LAMPORTS_PER_SOL } = require('@solana/web3.js');
const { AnchorProvider, Wallet, BN } = require('@anchor-lang/core');
const { PmAmmClient } = require('@pm-amm/sdk');
const { getAssociatedTokenAddressSync } = require('@solana/spl-token');
const { i80f48ToNumber, estimateSwapOutput } = require('@pm-amm/sdk/math');
const { chromium } = require('@playwright/test');
if (process.env.CONFIRM_DEVNET_TEST_TRANSACTIONS !== 'yes') throw new Error('Explicit devnet transaction opt-in required');
const report = { checkedAt: new Date().toISOString(), walletKind: 'ephemeral test keypair; never persisted', checks: [] };
const key = Keypair.generate();
report.wallet = key.publicKey.toBase58();
const program = new PublicKey('GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y');
const mint = new PublicKey('3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ');
const conn = new Connection('https://api.devnet.solana.com', { commitment: 'confirmed', disableRetryOnRateLimit: true });
const app = process.env.LIVE_APP_URL || 'https://solana-predictive-market-one.vercel.app';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function check(name, run) {
  try { const evidence = await run(); report.checks.push({name, status:'passed', evidence}); console.log('PASS',name,JSON.stringify(evidence)); return evidence; }
  catch(error) { report.checks.push({name, status:'failed', error:error.message}); console.error('FAIL',name,error.message); return null; }
}
async function confirmed(signature) {
  const status = (await conn.getSignatureStatuses([signature], {searchTransactionHistory:true})).value[0];
  assert.ok(status, 'Signature status unavailable'); assert.equal(status.err,null); assert.ok(['confirmed','finalized'].includes(status.confirmationStatus));
  return { signature, explorer:`https://explorer.solana.com/tx/${signature}?cluster=devnet` };
}
async function balance(mintKey) {
  const ata = getAssociatedTokenAddressSync(mintKey,key.publicKey);
  return BigInt((await conn.getTokenAccountBalance(ata)).value.amount);
}
function quote(m, side, raw) {
  const now=Math.floor(Date.now()/1000), end=Number(m.endTs.toString()), zero=i80f48ToNumber(m.lZero);
  const effective=zero*Math.sqrt(Math.max(end-now,1));
  const previous=zero*Math.sqrt(Math.max(end-Number(m.lastAccrualTs.toString()),1));
  const scale=previous===0?1:effective/previous;
  return Math.max(1,Math.floor(estimateSwapOutput(i80f48ToNumber(m.reserveYes)*scale,i80f48ToNumber(m.reserveNo)*scale,effective,raw*.98,side).output*.99));
}
(async()=>{
  const identity=await check('devnet safety checks',async()=>{
    assert.equal(await conn.getGenesisHash(),'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG');
    assert.equal((await conn.getAccountInfo(program)).executable,true);
    return {program:program.toBase58(),wallet:report.wallet};
  });
  if(!identity) return;
  const funded=await check('test-only collateral and SOL funding',async()=>{
    const response=await fetch('https://pm-amm-devnet.vercel.app/api/faucet',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({wallet:report.wallet}),signal:AbortSignal.timeout(30000)});
    assert.equal(response.ok,true,`Mock collateral issuer refused funding (${response.status}); testing is blocked, not passed.`);
    const faucet=await response.json();
    if(faucet.signature) await conn.confirmTransaction(faucet.signature,'confirmed');
    if(await conn.getBalance(key.publicKey)<.08*LAMPORTS_PER_SOL){
      const sig=await conn.requestAirdrop(key.publicKey,LAMPORTS_PER_SOL);await conn.confirmTransaction(sig,'confirmed');
    }
    const sol=await conn.getBalance(key.publicKey), collateral=await balance(mint);
    assert.ok(sol>.05*LAMPORTS_PER_SOL,'Insufficient devnet SOL; do not use a real-money wallet');assert.ok(collateral>=20_000_000n,'Insufficient mock USDC');
    return {solLamports:sol,mockUsdcRaw:collateral.toString()};
  });
  if(!funded)return;
  const client=PmAmmClient.fromProvider(new AnchorProvider(conn,new Wallet(key),{commitment:'confirmed'}),program,mint);
  const created=await check('isolated market creation',async()=>{
    const value=await client.send.createMarket({name:`Forecast QA devnet ${Date.now()}`,durationSecs:300,initialPriceBps:5000,depositUsdc:10,collateralMint:mint});
    return {...value,...await confirmed(value.signature)};
  });
  if(!created)return;
  const market=new PublicKey(created.marketPda);report.market=created.marketPda;
  await check('hosted wallet adapter connection and signed YES purchase',async()=>{
    const browser=await chromium.launch({headless:true});
    try{
      const page=await browser.newPage();
      // Only the ephemeral test wallet signs; a real Phantom extension is NOT being claimed as tested.
      await page.exposeFunction('__forecastTestSign',async(raw)=>{
        const transaction=Transaction.from(Buffer.from(raw,'base64'));
        const allowed=[program.toBase58(),'11111111111111111111111111111111','TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL','ComputeBudget111111111111111111111111111111'];
        assert.ok(transaction.feePayer.equals(key.publicKey));
        assert.ok(transaction.instructions.every(ix=>allowed.includes(ix.programId.toBase58())),'Unexpected program in browser transaction');
        transaction.partialSign(key);
        return Buffer.from(transaction.signatures.find(s=>s.publicKey.equals(key.publicKey)).signature).toString('base64');
      });
      await page.addInitScript(({address,bytes})=>{
        const listeners=new Map();
        const provider={isPhantom:true,isConnected:false,publicKey:{toBytes:()=>new Uint8Array(bytes),toBase58:()=>address,toString:()=>address},
          on(event,fn){listeners.set(event,fn);return this;},off(event){listeners.delete(event);return this;},
          async connect(){this.isConnected=true;return {publicKey:this.publicKey};},
          async disconnect(){this.isConnected=false;listeners.get('disconnect')?.();},
          async signTransaction(transaction){const raw=transaction.serialize({requireAllSignatures:false,verifySignatures:false});let binary='';raw.forEach(b=>binary+=String.fromCharCode(b));const signature=await window.__forecastTestSign(btoa(binary));const own=transaction.signatures.find(s=>s.publicKey.toBase58()===address);transaction.addSignature(own.publicKey,Uint8Array.from(atob(signature),c=>c.charCodeAt(0)));return transaction;},
          async signAllTransactions(transactions){return Promise.all(transactions.map(tx=>this.signTransaction(tx)));}
        };
        window.phantom={solana:provider};window.solana=provider;
      },{address:report.wallet,bytes:Array.from(key.publicKey.toBytes())});
      const response=await page.goto(`${app}/market/${created.marketPda}?side=yes`,{waitUntil:'domcontentloaded'});
      assert.equal(response.status(),200,'Hosted market route is not reachable');
      await page.getByRole('button',{name:'Select Wallet',exact:true}).first().click();
      await page.getByRole('button',{name:/Phantom/}).click();
      await page.getByLabel('You pay',{exact:true}).fill('0.1');
      const review=page.getByRole('button',{name:'Review buy yes',exact:true});await review.waitFor({timeout:45000});await review.click();
      await page.getByRole('button',{name:'Confirm in wallet',exact:true}).click();
      await page.locator('.status-message.success').filter({hasText:'Transaction confirmed'}).waitFor({timeout:90000});
      const link=page.getByRole('link',{name:'Verify transaction'});const href=await link.getAttribute('href');const signature=new URL(href).pathname.split('/').pop();
      return {...await confirmed(signature),walletAdapter:'Phantom-compatible injected ephemeral test provider; not an extension'};
    }finally{await browser.close();}
  });
  // Also verify direct SDK routes independently of the hosted adapter test.
  for(const side of ['yes','no'])await check(`on-chain ${side.toUpperCase()} purchase`,async()=>{
    const m=await client.fetchMarket(market);return confirmed(await client.send.swap(market,side==='yes'?'usdcToYes':'usdcToNo',100000,quote(m,side,100000)));
  });
  await check('add liquidity',async()=>confirmed(await client.send.depositLiquidity(market,1)));
  await check('withdraw liquidity',async()=>{const lp=await client.fetchLpPosition(market,key.publicKey);assert.ok(lp?.shares.gt(new BN(10)));return confirmed(await client.send.withdrawLiquidity(market,lp.shares.div(new BN(10))));});
  await check('redeem matching outcome pairs',async()=>{const m=await client.fetchMarket(market);const yes=await balance(m.yesMint),no=await balance(m.noMint);const raw=Number([yes,no,10000n].reduce((a,b)=>a<b?a:b));assert.ok(raw>0);return {...await confirmed(await client.send.redeemPair(market,raw)),pairsRaw:raw};});
  await check('authority resolution after trading ends',async()=>{
    const m=await client.fetchMarket(market);const seconds=Number(m.endTs.toString())-Math.floor(Date.now()/1000)+5;
    assert.ok(seconds<330,'Unexpected duration');if(seconds>0)await sleep(seconds*1000);
    const evidence=await confirmed(await client.send.resolveMarket(market,'yes'));assert.equal((await client.fetchMarket(market)).resolved,true);return evidence;
  });
  await check('LP residual claim',async()=>confirmed(await client.send.claimLpResiduals(market)));
  await check('winning outcome claim',async()=>confirmed(await client.send.claimWinnings(market)));
})().catch(error=>{report.checks.push({name:'unexpected runner failure',status:'failed',error:error.message});}).finally(()=>{
  report.ok=report.checks.length>=11&&report.checks.every(c=>c.status==='passed');
  report.limitations=['Ephemeral injected provider is not a real Phantom/Solflare extension or hardware wallet.','Only the isolated QA market and test assets are mutated. No mainnet assets or existing user markets are touched.'];
  fs.mkdirSync('test-results',{recursive:true});fs.writeFileSync('test-results/devnet-lifecycle.json',JSON.stringify(report,null,2));
  if(process.env.GITHUB_ACTIONS)console.log(`::notice title=Devnet lifecycle evidence::${JSON.stringify(report).replace(/%/g,'%25')}`);
  if(!report.ok)process.exitCode=1;
});
