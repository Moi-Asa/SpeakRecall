/** Shrinks long review text so the question and answer fit on one screen instead of scrolling.
 * Width counts Japanese characters as two, as they are about twice as wide as Latin letters. */
export function textWidth(text:string){
 let width=0;
 for(const char of text)width+=/[　-鿿＀-￯]/.test(char)?2:1;
 return width;
}
/** Font scale for the question: 1 up to `fits` width, then shrinking with the square root of the extra text
 * (area grows with the square of the size). After the answer is shown the question steps back a little. */
export function promptScale(text:string,revealed=false,fits=44,min=0.56){
 const width=textWidth(text),scale=width<=fits?1:Math.sqrt(fits/width);
 return Math.max(min,Math.min(1,scale*(revealed?0.78:1)));
}
export function answerScale(text:string,fits=60,min=0.7){
 const width=textWidth(text);
 return width<=fits?1:Math.max(min,Math.sqrt(fits/width));
}
