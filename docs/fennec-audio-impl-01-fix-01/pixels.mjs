// Count the orange fur in a 44 CSS-pixel square at device scale factor 1.
export async function foxPixels(p,buf,xy){
  return await p.evaluate(async ({png,xy})=>{
     if(!xy)return 0
     const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob())
     const c=document.createElement('canvas');c.width=c.height=44
     const ctx=c.getContext('2d')
     ctx.drawImage(image,22-xy[0],22-xy[1]);image.close()
     const a=ctx.getImageData(0,0,44,44).data
     let count=0
     for(let i=0;i<a.length;i+=4)if(a[i]>=224&&a[i+1]>=126&&a[i+1]<=174&&a[i+2]<100)count++
     return count
   },{png:buf.toString('base64'),xy})
}
