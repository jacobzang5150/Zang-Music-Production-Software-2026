// Display USD to cent precision, but omit both decimal digits for whole dollars.
// Format first so normal cent rounding also applies to computed amounts.
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2});
export function formatMoney(value:number):string{
 return usd.format(value).replace(/\.00$/,'');
}
