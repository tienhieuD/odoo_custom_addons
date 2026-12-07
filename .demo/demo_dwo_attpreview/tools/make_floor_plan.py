"""Builds static/samples/floor-plan.dxf (a fictional house: 13 layers, hatches, doors, furniture, grid, title block). Needs: pip install ezdxf."""
import math, ezdxf
from ezdxf import colors
doc = ezdxf.new('R2010', setup=True); doc.header['$INSUNITS'] = 4
msp = doc.modelspace()
L = {'A-WALL':7,'A-WALL-FILL':8,'A-DOOR':3,'A-GLAZ':4,'A-FURN':5,'A-FLOR-PATT':9,'A-ANNO-TEXT':1,'A-ANNO-DIMS':2,'A-GRID':6,'A-STAIR':30,'A-EQPM':140,'A-SITE':94,'A-TITLE':7}
for n,c in L.items(): doc.layers.add(n, color=c)
doc.layers.get('A-GRID').dxf.linetype = 'DASHDOT' if 'DASHDOT' in doc.linetypes else 'Continuous'
def line(a,b,l): msp.add_line(a,b,dxfattribs={'layer':l})
def rect(x1,y1,x2,y2,l,close=True): return msp.add_lwpolyline([(x1,y1),(x2,y1),(x2,y2),(x1,y2)],close=close,dxfattribs={'layer':l})
def text(s,x,y,h=200,l='A-ANNO-TEXT',rot=0,center=False):
    t=msp.add_text(s,height=h,rotation=rot,dxfattribs={'layer':l,'style':'OpenSans' if 'OpenSans' in doc.styles else 'Standard'})
    t.set_placement((x,y),align=ezdxf.enums.TextEntityAlignment.MIDDLE_CENTER if center else ezdxf.enums.TextEntityAlignment.LEFT)
def solid(x1,y1,x2,y2,l='A-WALL-FILL'):
    h=msp.add_hatch(color=8,dxfattribs={'layer':l}); h.set_solid_fill(); h.paths.add_polyline_path([(x1,y1),(x2,y1),(x2,y2),(x1,y2)],is_closed=True)
def pattern(x1,y1,x2,y2,name,scale,angle=0,l='A-FLOR-PATT'):
    h=msp.add_hatch(color=9,dxfattribs={'layer':l}); h.set_pattern_fill(name,scale=scale,angle=angle); h.paths.add_polyline_path([(x1,y1),(x2,y1),(x2,y2),(x1,y2)],is_closed=True)

# ---- walls: segment with openings [(start, width, 'door'|'win'|'open', swing)]
def wall(x1,y1,x2,y2,t,ops=()):
    horiz = abs(y1-y2)<1; a,b = (x1,x2) if horiz else (y1,y2); lo,hi = min(a,b),max(a,b)
    cuts=sorted(ops,key=lambda o:o[0]); cur=lo; pieces=[]
    for o in cuts:
        pieces.append((cur,o[0])); cur=o[0]+o[1]
    pieces.append((cur,hi))
    def R(p,q):
        if q-p<1: return
        if horiz: rect(p,y1-t/2,q,y1+t/2,'A-WALL'); solid(p,y1-t/2,q,y1+t/2)
        else: rect(x1-t/2,p,x1+t/2,q,'A-WALL'); solid(x1-t/2,p,x1+t/2,q)
    for p,q in pieces: R(p,q)
    for s,w,kind,*sw in ops:
        e=s+w
        if kind=='win':
            for off in (-t/2,0,t/2):
                if horiz: line((s,y1+off),(e,y1+off),'A-GLAZ')
                else: line((x1+off,s),(x1+off,e),'A-GLAZ')
            if horiz: line((s,y1-t/2),(s,y1+t/2),'A-WALL'); line((e,y1-t/2),(e,y1+t/2),'A-WALL')
            else: line((x1-t/2,s),(x1+t/2,s),'A-WALL'); line((x1-t/2,e),(x1+t/2,e),'A-WALL')
        elif kind=='door':
            side = sw[0] if sw else 1   # +1/-1 swing side, hinge at start
            if horiz:
                hx,hy=s,y1; msp.add_line((hx,hy),(hx,hy+side*w),dxfattribs={'layer':'A-DOOR'})
                msp.add_arc((hx,hy),w,0 if side>0 else -90,90 if side>0 else 0,dxfattribs={'layer':'A-DOOR'})
                line((s,y1-t/2),(s,y1+t/2),'A-WALL'); line((e,y1-t/2),(e,y1+t/2),'A-WALL')
            else:
                hx,hy=x1,s; msp.add_line((hx,hy),(hx+side*w,hy),dxfattribs={'layer':'A-DOOR'})
                msp.add_arc((hx,hy),w,90 if side<0 else 0,180 if side<0 else 90,dxfattribs={'layer':'A-DOOR'})
                line((x1-t/2,s),(x1+t/2,s),'A-WALL'); line((x1-t/2,e),(x1+t/2,e),'A-WALL')
        else:
            if horiz: line((s,y1-t/2),(s,y1+t/2),'A-WALL'); line((e,y1-t/2),(e,y1+t/2),'A-WALL')
            else: line((x1-t/2,s),(x1+t/2,s),'A-WALL'); line((x1-t/2,e),(x1+t/2,e),'A-WALL')

W,H,T,t=14000,10000,250,120
# floor finishes first (under the walls)
pattern(4000,0,10000,6000,'ANSI31',600,45)            # living: wood strips
pattern(10000,4500,14000,7000,'NET',300,0)           # bath tiles
pattern(4000,6000,10000,10000,'NET',350,0)           # kitchen tiles
pattern(0,0,4000,5500,'ANSI37',500,0)                # garage concrete
# exterior walls
wall(0,0,W,0,T,[(5200,2600,'win'),(10800,1800,'win'),(1000,2400,'door',1)])
wall(0,H,W,H,T,[(600,1500,'win'),(5000,1800,'win'),(11000,1500,'win')])
wall(0,0,0,H,T,[(6800,1500,'win')])
wall(W,0,W,H,T,[(1200,1800,'win'),(8000,1600,'win')])
# interior walls
wall(4000,0,4000,H,t,[(2200,900,'door',1),(7000,900,'door',1)])
wall(10000,0,10000,H,t,[(1500,900,'door',-1),(5100,800,'door',-1),(7800,900,'door',-1),(3200,1800,'open'),(8700,1200,'open')])
wall(0,5500,4000,5500,t,[(1500,900,'door',-1)])
wall(10000,4500,W,4500,t); wall(10000,7000,W,7000,t)
wall(4000,6000,10000,6000,t,[(2500,2800,'open')])
# stair (L-shaped, hall) with arrow
for i in range(14): line((300,5800+i*300),(2100,5800+i*300),'A-STAIR')
rect(300,5800,2100,9400,'A-STAIR'); line((1200,5800),(1200,9100),'A-STAIR'); msp.add_lwpolyline([(1050,8900),(1200,9150),(1350,8900)],dxfattribs={'layer':'A-STAIR'}); text('UP',1200,9650,160,'A-STAIR',center=True)
# furniture
def bed(x,y,w=1800,d=2000,tag='BED'):
    rect(x,y,x+w,y+d,'A-FURN'); rect(x+60,y+60,x+w-60,y+d*0.78,'A-FURN')
    for dx in (100,w/2+80): rect(x+dx,y+d-520,x+dx+w/2-180,y+d-120,'A-FURN')
    rect(x-450,y+d-480,x-50,y+d-80,'A-FURN'); rect(x+w+50,y+d-480,x+w+450,y+d-80,'A-FURN')
def table(cx,cy,w,d,chairs):
    rect(cx-w/2,cy-d/2,cx+w/2,cy+d/2,'A-FURN')
    for i in range(chairs):
        x=cx-w/2+(i+0.5)*w/chairs
        msp.add_circle((x,cy+d/2+260),190,dxfattribs={'layer':'A-FURN'}); msp.add_circle((x,cy-d/2-260),190,dxfattribs={'layer':'A-FURN'})
def sofa(x,y,w,d=900):
    rect(x,y,x+w,y+d,'A-FURN'); rect(x+80,y+d*0.35,x+w-80,y+d-60,'A-FURN')
    for i in range(1,int(w//800)): line((x+i*w/(w//800),y+d*0.35),(x+i*w/(w//800),y+d-60),'A-FURN')
bed(10700,600,1800,2000); bed(10900,7900,1600,1800)           # bedrooms
rect(13100,300,13800,3500,'A-FURN'); rect(13100,7200,13800,9700,'A-FURN')   # wardrobes
for yy in (300,1000,1700,2400,3100): line((13100,yy),(13800,yy),'A-FURN')
sofa(5000,300,3000); sofa(4300,1600,900); rect(5800,1700,7200,2600,'A-FURN')   # living
rect(8300,300,9700,900,'A-EQPM'); msp.add_circle((9000,600),120,dxfattribs={'layer':'A-EQPM'}) # tv unit
table(7000,4300,2200,1000,5)                                    # dining
rect(4300,9300,9700,9750,'A-EQPM'); rect(4300,6300,4750,9300,'A-EQPM')       # kitchen counters
for i in range(4): msp.add_circle((5200+i*350,9525),110,dxfattribs={'layer':'A-EQPM'})
rect(7200,9330,8000,9720,'A-EQPM'); msp.add_circle((7600,9525),150,dxfattribs={'layer':'A-EQPM'})
rect(7000,7500,9000,8300,'A-FURN')                                # island
# bath
rect(13300,4700,13900,5900,'A-EQPM'); msp.add_ellipse((13600,5300),(0,550,0),0.42,dxfattribs={'layer':'A-EQPM'})
rect(10200,4700,11300,5200,'A-EQPM'); msp.add_ellipse((10750,4950),(300,0,0),0.7,dxfattribs={'layer':'A-EQPM'})
rect(10200,6300,10800,6900,'A-EQPM'); msp.add_circle((10500,6600),200,dxfattribs={'layer':'A-EQPM'})
rect(11500,6000,13900,6900,'A-EQPM'); msp.add_lwpolyline([(11500,6000),(13900,6900)],dxfattribs={'layer':'A-EQPM'})
# car in the garage (top view)
msp.add_lwpolyline([(700,600),(3300,600),(3450,1500),(3450,3600),(3300,4900),(700,4900),(550,3600),(550,1500)],close=True,dxfattribs={'layer':'A-SITE'})
rect(900,1300,3100,2300,'A-SITE'); rect(900,3000,3100,4000,'A-SITE')
for x,y in ((650,1000),(3350,1000),(650,4500),(3350,4500)): rect(x-100,y-250,x+100,y+250,'A-SITE')
# study desk
rect(500,6000,1900,6600,'A-FURN') if False else None
rect(2600,9200,3800,9750,'A-FURN'); msp.add_circle((3200,8800),230,dxfattribs={'layer':'A-FURN'}); rect(2700,6200,3800,6500,'A-FURN')
# grid axes with bubbles
for i,x in enumerate((0,4000,10000,W)):
    line((x,-1500),(x,H+1500),'A-GRID'); msp.add_circle((x,-1850),350,dxfattribs={'layer':'A-GRID'}); text(chr(65+i),x,-1850,300,'A-GRID',center=True)
for i,y in enumerate((0,5500,H)):
    line((-1500,y),(W+1500,y),'A-GRID'); msp.add_circle((-1850,y),350,dxfattribs={'layer':'A-GRID'}); text(str(i+1),-1850,y,300,'A-GRID',center=True)
# dimensions (ticks + text), two chains
def dim_h(y,xs,off=0):
    line((xs[0],y),(xs[-1],y),'A-ANNO-DIMS')
    for x in xs: line((x-90,y-90+0),(x+90,y+90),'A-ANNO-DIMS'); line((x,y-180),(x,y+180),'A-ANNO-DIMS')
    for a,b in zip(xs,xs[1:]): text(f'{int(b-a):,}'.replace(',',' '),(a+b)/2,y+280,170,'A-ANNO-DIMS',center=True)
def dim_v(x,ys):
    line((x,ys[0]),(x,ys[-1]),'A-ANNO-DIMS')
    for y in ys: line((x-90,y-90),(x+90,y+90),'A-ANNO-DIMS'); line((x-180,y),(x+180,y),'A-ANNO-DIMS')
    for a,b in zip(ys,ys[1:]): text(f'{int(b-a):,}'.replace(',',' '),x-280,(a+b)/2,170,'A-ANNO-DIMS',rot=90,center=True)
dim_h(-900,[0,4000,10000,W]); dim_h(H+900,[0,5000,10000,W]); dim_v(W+900,[0,4500,7000,H]); dim_v(-900,[0,5500,H])
# room labels
for s,a,x,y in (('GARAGE','22.0 m2',2000,2750),('STUDY / HALL','24.5 m2',2000,7550),('LIVING ROOM','36.0 m2',7000,3000),('KITCHEN & DINING','40.0 m2',5900,7400),('BEDROOM 1','18.0 m2',12000,3800),('BATH','7.0 m2',12000,5750),('BEDROOM 2','12.0 m2',12000,7500)):
    text(s,x,y,230,center=True); text(a,x,y-330,170,center=True)
# north arrow, scale bar, notes, title block
msp.add_circle((W+3200,H-500),600,dxfattribs={'layer':'A-TITLE'}); msp.add_lwpolyline([(W+3200,H+300),(W+2950,H-900),(W+3200,H-700),(W+3450,H-900)],close=True,dxfattribs={'layer':'A-TITLE'}); text('N',W+3200,H+650,300,'A-TITLE',center=True)
for i in range(5):
    x=1000+i*1000; rect(x,-4300,x+1000,-4150,'A-TITLE'); 
    if i%2==0: solid(x,-4300,x+1000,-4150,'A-TITLE')
    text(str(i),x,-4650,160,'A-TITLE',center=True)
text('5 m',6000,-4650,160,'A-TITLE',center=True); text('SCALE 1:100',1000,-3800,200,'A-TITLE')
x0,y0=7500,-5900; rect(x0,y0,x0+7200,y0+2200,'A-TITLE'); line((x0,y0+1100),(x0+7200,y0+1100),'A-TITLE'); line((x0+4200,y0),(x0+4200,y0+1100),'A-TITLE')
text('GROUND FLOOR PLAN',x0+300,y0+1550,360,'A-TITLE'); text('RESIDENCE A-12 - SAMPLE',x0+300,y0+620,200,'A-TITLE'); text('SHEET A-101',x0+4450,y0+620,200,'A-TITLE'); text('Fictional house, for demonstration only.',x0+300,y0+250,150,'A-TITLE')
text('NOTES: dimensions in mm. Walls 250 external, 120 internal.',-1500,-5500,150,'A-TITLE')
import os; doc.saveas(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'static', 'samples', 'floor-plan.dxf'))
print(len(msp), 'entities', len(doc.layers),'layers')
