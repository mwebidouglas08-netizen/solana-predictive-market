const {Connection,PublicKey}=require('@solana/web3.js');
const {PmAmmClient}=require('@pm-amm/sdk');
(async()=>{
 const c=new Connection('https://api.devnet.solana.com','confirmed');
 const client=PmAmmClient.readOnly(c,new PublicKey('GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y'),new PublicKey('3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ'));
 const m=await client.fetchAllMarkets(443);
 const matching=m.filter(x=>x.account.collateralMint.toBase58()==='3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ');
 console.log(JSON.stringify({total:m.length,matching:matching.length}));
})().catch(e=>{console.error(e.message);process.exit(1)});
