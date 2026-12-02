// Subscription arithmetic for docs/PRICING.md. No network, no AI calls.
const fx=Number(process.argv[2]??160); // yen per dollar
const card=.868/160*fx;              // measured 2026-11-09: suggestion + compact Terra materials, 30 samples
const evaluate=.0000637*fx;          // measured 2026-11-10: Luna evaluation, 5 samples
const transcribe=seconds=>.0045*seconds/60*fx; // gpt-transcribe list price per minute, 2026-11-25
const use=(cards,answers,recordings,seconds)=>cards*card+answers*evaluate+recordings*transcribe(seconds);
const net=(price,tax)=>price/(tax?1.1:1)*.85,price=900,income=net(price,true);
console.log(`1ドル${fx}円 / カード${card.toFixed(2)}円 / 評価${evaluate.toFixed(3)}円 / 録音の送信 5秒${transcribe(5).toFixed(3)}円・15秒${transcribe(15).toFixed(3)}円 / ${price}円の手取り${income.toFixed(0)}円（税を引かないと${net(price).toFixed(0)}円）`);
const plans={'当初案 300枚・50回・録音50回':[300,50,50],'採用案 200枚・50回・録音20回':[200,50,20],'控えめ 150枚・30回・録音10回':[150,30,10]};
for(const [name,[cards,day,rec]] of Object.entries(plans)){
 const phone=use(cards,day*30,0,0),worst=use(cards,day*30,rec*30,15);
 console.log(`Pro ${name}: 端末内だけ ${phone.toFixed(0)}円→残り${(income-phone).toFixed(0)}円(${((income-phone)/income*100).toFixed(0)}%) / 録音も上限 ${worst.toFixed(0)}円→残り${(income-worst).toFixed(0)}円(${((income-worst)/income*100).toFixed(0)}%)`);
}
const typicalPro=use(100,300,300,5),typicalFree=use(5,30,30,5);
console.log(`普通の使い方 Pro ${typicalPro.toFixed(0)}円→残り${(income-typicalPro).toFixed(0)}円 / Free ${typicalFree.toFixed(1)}円`);
for(const [name,args] of Object.entries({'当初案 15枚・10回・録音10回':[15,300,300,15],'採用案 15枚・10回・録音5回':[15,300,150,15],'採用案・iPhone端末内':[15,300,0,0],'控えめ 10枚・5回・録音3回':[10,150,90,15]}))console.log(`Free 最大 ${name}: ${use(...args).toFixed(0)}円`);
const fixedSmall=(7+99/12)*fx,fixedGrown=(7+25+99/12)*fx;
console.log(`固定費 小 ${fixedSmall.toFixed(0)}円 / Supabase Pro込み ${fixedGrown.toFixed(0)}円 / 必要なPro ${(fixedSmall/(income-typicalPro)).toFixed(1)}人`);
const worstPro=use(200,1500,600,15),worstFree=use(15,300,150,15);
for(const [users,rate,fixed] of [[100,.05,fixedSmall],[300,.05,fixedSmall],[1000,.03,fixedGrown],[1000,.05,fixedGrown],[1000,.1,fixedGrown]]){
 const pro=users*rate,free=users-pro;
 console.log(`${users}人・Pro${rate*100}%: 普通 ${(pro*(income-typicalPro)-free*typicalFree-fixed).toFixed(0)}円 / 全員が上限いっぱい ${(pro*(income-worstPro)-free*worstFree-fixed).toFixed(0)}円`);
}
const flex=card*.5; // official Flex price is half of Standard; quality and speed are not measured here
console.log(`教材をFlex料金にした場合の目安: カード ${flex.toFixed(2)}円、普通のPro ${(typicalPro-100*(card-flex)).toFixed(0)}円、Free ${(typicalFree-5*(card-flex)).toFixed(1)}円`);