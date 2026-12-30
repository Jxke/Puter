export const states=[
  ['Idle',6,235,'Breathe and blink'],
  ['Right',8,105,'Run right'],
  ['Left',8,105,'Run left'],
  ['Wave',4,160,'Wave hello'],
  ['Jump',5,145,'Crouch, lift off, reach the apex, descend and land'],
  ['Error',8,180,'React to a mistake'],
  ['Waiting',6,220,'Wait for input'],
  ['Working',6,135,'Concentrate on a task'],
  ['Review',6,160,'Inspect the result'],
  ['Look',16,260,'Look clockwise from straight up in 22.5° steps across two rows']
];

export function brief(subject){
  return `Create a custom animated desktop pet for Puter: ${subject.trim()||'a tiny cloud carrying a satchel'}.
Use the attached Puter sheet for style, grid and motion. Keep my subject recognizable and unmistakably cute and chibi. Give it an oversized rounded head, tiny body, short attached limbs, little shoes, expressive ink eyes, soft cheeks, chunky dark outlines, restrained shading and one signature detail. Preserve the requested palette. Show one transparent idle design beside Puter at desktop size and wait for approval.

After approval, use the Create Pet skill if available. Use the approved idle artwork as the model for EVERY strip. Record its head width, crown-to-chin height, eye spacing, body height, foot midpoint and sole line in pixels. Reuse the same proportions, outline weight and costume. For a 192 × 208 cell, aim for a standing height of about 128 px, feet centered at x=96 with the last solid sole pixel at y=179 (zero-based). Keep contact poses within 1 px of that floor. No painted ground, shadows, text, grids, effects, fake checkerboards, detached parts or cropped edges.

• Draw one eight-frame LEFT run first. Alternate contact, compression, push-off and airborne phases for each foot. Match idle head width AND height within about 3%, including the cheeks and chin. Preserve leg length and the planted foot line. Allow small natural bob and real lift. Never shrink a frame to fit a wide stride or stretch the head to fix it. Mirror each finished cell horizontally in place for RIGHT, preserving frame order, timing and baseline. Restore asymmetric markings without changing the gait.
• Preview idle → left → idle → right at 105 ms per running frame. Check the loop seam and both transitions before making more rows. Redraw bad frames. Do not normalize each pose independently to its bounding box.
• Keep feet planted through gestures and all 16 looks. Turn the gaze smoothly around the same body, with no size jump at either row boundary. For jumps preserve real lift and return to the same ground. Use one uniform scale across all poses, with clear margins including the apex.

Generate transparent strips separately. Assemble with code into a downloadable transparent PNG or WebP up to 20 MiB, exactly 1536 × 2288 pixels, 8 columns × 11 rows of 192 × 208. Fill from the left. Copy the approved neutral pose to row 1 column 7. Leave all 14 unused cells fully transparent. Final row order (one-based):
${states.map(([,n,,action],i)=>`${i===9?'10–11':i+1}. ${action} (${n} frames)`).join('\n')}
Verify 73 animation poses plus neutral, native alpha, and no bleed or clipping. Check every row against idle on a common baseline, including the last-to-first look. Puter fits standing idle to about 99 px tall with feet 2 px above the bottom of a 150 × 150 window. Preview using that same scale and offset for all frames. Share the sheet, an animated comparison and measured differences in head size and foot contact. If you cannot verify a check, say so. Do not activate or replace my ChatGPT pet.`;
}

// Desktop and studio share a 150px viewport. A single transform per sheet
// keeps the planted feet fixed without cancelling jump height or stride.
export const crtLayout={x:0,y:8.5,width:150,height:162.5};

export function inspectPixels(bytes,height,validate=true){
  let left=192,right=0,top=208,bottom=0,sole=0,idleHeight=0;
  for(let row=0;row<(height===2288?10:9);row++){
    for(let i=0;i<states[row][1];i++){
      const x=i%8*192,y=(row+Math.floor(i/8))*208;
      let ink=0,clear=0,first=208,last=0;
      for(let j=0;j<208;j++){
        let start=192,end=0;
        for(let col=0,k=((j+y)*1536+x)*4+3;col<192;col++,k+=4){
          if(bytes[k]>64){
            ink++;
            start=Math.min(start,col);
            end=col+1;
          }
          if(bytes[k]===0)clear++;
        }
        if(end>0){
          left=Math.min(left,start);
          right=Math.max(right,end);
          first=Math.min(first,j);
          last=j+1;
        }
      }
      const label=states[row][0]+' frame '+(i+1);
      if(validate&&ink<64)throw Error(label+' is empty. Ask ChatGPT to refill that cell.');
      if(validate&&clear<64)throw Error(label+' needs a transparent background.');
      top=Math.min(top,first);
      bottom=Math.max(bottom,last);
      if(row===0){
        sole=Math.max(sole,last);
        if(i===0)idleHeight=last-first;
      }
    }
  }
  if(idleHeight<=0)return crtLayout;
  // Keep even the widest gesture and the jump apex inside the window.
  const scale=Math.min(99/idleHeight,146/(right-left),146/(bottom-top));
  const x=Math.max(2-left*scale,Math.min(75-96*scale,148-right*scale));
  const y=Math.min(148-sole*scale,149-bottom*scale);
  return {x,y,width:192*scale,height:208*scale};
}

export function measureSheet(image,validate=true){
  const buffer=new OffscreenCanvas(image.width,image.height).getContext('2d');
  buffer.drawImage(image,0,0);
  const {data}=buffer.getImageData(0,0,image.width,image.height);
  return inspectPixels(data,image.height,validate);
}

export function paintPose(ctx,image,layout,row,frame){
  const {x,y,width,height}=layout;
  ctx.save();
  ctx.scale(ctx.canvas.width/150,ctx.canvas.height/150);
  ctx.clearRect(0,0,150,150);
  ctx.drawImage(image,frame*192,row*208,192,208,x,y,width,height);
  ctx.restore();
}

export function customPose(d,pose,hasLooks){
  if(d.motion==='off')return [0,0];
  if(['held','dragging'].includes(d.gesture))return [4,2];
  if(d.gesture==='press')return [0,0];
  if(d.flight){
    const phase=d.flight.split('-')[1];
    return [4,({rise:1,float:2,fall:3,land:4})[phase]??2];
  }
  if(d.celebrate)return [d.celebrate==='jump'?4:3];
  if(d.walking==='true')return [d.walkDirection==='left'?2:1];
  const activity={queued:6,sending:7,attention:5,completed:8}[d.activity];
  if(activity)return [activity];
  if(d.mood==='resting'||pose==='sleep')return [0,0];
  if(d.mood==='tired')return [6];
  if(hasLooks&&Number.isInteger(pose)&&pose>=0&&pose<16)return [9+Math.floor(pose/8),pose%8];
  if(d.working==='true')return [7];
  return [d.hover==='true'&&!hasLooks?3:0];
}
