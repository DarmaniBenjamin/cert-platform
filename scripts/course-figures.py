#!/usr/bin/env python3
"""
Draws the CCNA course figures as SVG files in
content/courses/ccna-networking-fundamentals/media/ (run from the project folder):

    python3 scripts/course-figures.py

Every figure is drawn from basic shapes in this file, so it can be changed and
redrawn at any time. The importer uploads the SVG files when the course is imported.
"""
import os, re
from xml.sax.saxutils import escape
G="#059669"; GL="#ecfdf5"; T="#171d1a"; M="#66716b"; B="#e1e8e4"; A="#d97706"; AL="#fffbeb"; R="#dc2626"; RL="#fef2f2"; BL="#2563eb"; BLL="#eff6ff"; P="#7c3aed"; PL="#f5f3ff"; S="#f5f7f6"
FONT="Inter, 'Segoe UI', Arial, sans-serif"; MONO="'JetBrains Mono', Consolas, monospace"
def svg(w,h,body,title=""):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" font-family="{FONT}"><rect width="{w}" height="{h}" rx="14" fill="#ffffff"/>{"".join(body)}</svg>'
def text(x,y,s,size=14,fill=T,anchor="middle",weight=400,mono=False,italic=False):
    f=f' font-family="{MONO}"' if mono else ""
    st=' font-style="italic"' if italic else ""
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}"{f}{st}>{escape(str(s))}</text>'
def lines(x,y,items,size=13,fill=T,anchor="middle",gap=None,weight=400,mono=False):
    gap=gap or size*1.35
    return "".join(text(x,y+i*gap,s,size,fill,anchor,weight,mono) for i,s in enumerate(items))
def line(x1,y1,x2,y2,stroke=M,w=2,dash=None,op=1):
    d=f' stroke-dasharray="{dash}"' if dash else ""
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{stroke}" stroke-width="{w}"{d} stroke-opacity="{op}" stroke-linecap="round"/>'
def arrow(x1,y1,x2,y2,stroke=M,w=2,dash=None,head=9):
    import math
    a=math.atan2(y2-y1,x2-x1); hx1=x2-head*math.cos(a-0.45); hy1=y2-head*math.sin(a-0.45); hx2=x2-head*math.cos(a+0.45); hy2=y2-head*math.sin(a+0.45)
    return line(x1,y1,x2,y2,stroke,w,dash)+f'<path d="M{hx1:.1f} {hy1:.1f} L{x2} {y2} L{hx2:.1f} {hy2:.1f}" fill="none" stroke="{stroke}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
def box(x,y,w,h,fill=S,stroke=B,r=10,sw=1.5,dash=None):
    d=f' stroke-dasharray="{dash}"' if dash else ""
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>'
def pill(x,y,s,fill=GL,color=G,size=12,pad=10):
    w=len(s)*size*0.6+pad*2
    return box(x-w/2,y-size,w,size*1.9,fill,fill,size)+text(x,y+size*0.38,s,size,color,weight=600)
# device icons centred on (x,y)
def router(x,y,s=1,c=G,label=None,sub=None):
    o=f'<g transform="translate({x} {y}) scale({s})"><ellipse rx="30" ry="18" fill="{GL}" stroke="{c}" stroke-width="2.5"/><path d="M-15 -5 h9 m-3.5 -3.5 l3.5 3.5 -3.5 3.5 M15 5 h-9 m3.5 -3.5 l-3.5 3.5 3.5 3.5 M-5 -13 v8 M5 13 v-8" stroke="{c}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>'
    return o+_lab(x,y+36*s,label,sub)
def switch(x,y,s=1,c=G,label=None,sub=None):
    o=f'<g transform="translate({x} {y}) scale({s})"><rect x="-32" y="-15" width="64" height="30" rx="5" fill="{GL}" stroke="{c}" stroke-width="2.5"/><path d="M-19 -6 h26 m-5 -4 l5 4 -5 4 M19 6 h-26 m5 -4 l-5 4 5 4" stroke="{c}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>'
    return o+_lab(x,y+34*s,label,sub)
def l3switch(x,y,s=1,c=G,label=None,sub=None):
    o=f'<g transform="translate({x} {y}) scale({s})"><rect x="-32" y="-17" width="64" height="34" rx="6" fill="{GL}" stroke="{c}" stroke-width="2.5"/><circle r="8" fill="none" stroke="{c}" stroke-width="2"/><path d="M-25 -7 h10 M25 7 h-10 M-25 7 h10 M25 -7 h-10" stroke="{c}" stroke-width="2" stroke-linecap="round"/></g>'
    return o+_lab(x,y+36*s,label,sub)
def firewall(x,y,s=1,c=R,label=None,sub=None):
    o=f'<g transform="translate({x} {y}) scale({s})"><rect x="-28" y="-20" width="56" height="40" rx="4" fill="{RL}" stroke="{c}" stroke-width="2.5"/><path d="M-28 -7 h56 M-28 7 h56 M-10 -20 v13 M12 -20 v13 M0 -7 v14 M-18 7 v13 M18 7 v13" stroke="{c}" stroke-width="1.8"/></g>'
    return o+_lab(x,y+38*s,label,sub)
def ap(x,y,s=1,c=G,label=None,sub=None):
    o=f'<g transform="translate({x} {y}) scale({s})"><ellipse cy="6" rx="26" ry="11" fill="{GL}" stroke="{c}" stroke-width="2.5"/><path d="M-12 -8 a17 17 0 0 1 24 0 M-19 -15 a27 27 0 0 1 38 0" fill="none" stroke="{c}" stroke-width="2.2" stroke-linecap="round"/><circle cy="-2" r="2.5" fill="{c}"/></g>'
    return o+_lab(x,y+34*s,label,sub)
def wlc(x,y,s=1,c=G,label=None,sub=None):
    o=f'<g transform="translate({x} {y}) scale({s})"><rect x="-34" y="-15" width="68" height="30" rx="4" fill="{GL}" stroke="{c}" stroke-width="2.5"/><path d="M-20 2 a10 10 0 0 1 14 0 M-25 -3 a17 17 0 0 1 24 0" fill="none" stroke="{c}" stroke-width="2" stroke-linecap="round"/><circle cx="-13" cy="6" r="2" fill="{c}"/><path d="M6 -5 h20 M6 1 h20 M6 7 h14" stroke="{c}" stroke-width="2" stroke-linecap="round"/></g>'
    return o+_lab(x,y+34*s,label,sub)
def server(x,y,s=1,c=G,label=None,sub=None):
    o=f'<g transform="translate({x} {y}) scale({s})"><rect x="-17" y="-24" width="34" height="48" rx="4" fill="{GL}" stroke="{c}" stroke-width="2.5"/><path d="M-9 -13 h18 M-9 -5 h18 M-9 3 h18" stroke="{c}" stroke-width="2" stroke-linecap="round"/><circle cy="14" r="2.6" fill="{c}"/></g>'
    return o+_lab(x,y+40*s,label,sub)
def pc(x,y,s=1,c=G,label=None,sub=None):
    o=f'<g transform="translate({x} {y}) scale({s})"><rect x="-22" y="-20" width="44" height="30" rx="3" fill="{GL}" stroke="{c}" stroke-width="2.5"/><path d="M-7 10 v7 M7 10 v7 M-14 18 h28" stroke="{c}" stroke-width="2.5" stroke-linecap="round"/></g>'
    return o+_lab(x,y+38*s,label,sub)
def phone(x,y,s=1,c=G,label=None,sub=None):
    o=f'<g transform="translate({x} {y}) scale({s})"><rect x="-20" y="-14" width="40" height="28" rx="5" fill="{GL}" stroke="{c}" stroke-width="2.5"/><rect x="-14" y="-8" width="14" height="10" rx="2" fill="none" stroke="{c}" stroke-width="1.8"/><path d="M5 -7 h8 M5 -2 h8 M5 3 h8" stroke="{c}" stroke-width="2" stroke-linecap="round"/><path d="M-24 -10 q-6 12 0 22" fill="none" stroke="{c}" stroke-width="3" stroke-linecap="round"/></g>'
    return o+_lab(x,y+32*s,label,sub)
def cloud(x,y,s=1,c=M,label=None,sub=None,fill=S):
    o=f'<g transform="translate({x} {y}) scale({s})"><path d="M-40 16 a16 16 0 0 1 4 -31 a22 22 0 0 1 40 -6 a17 17 0 0 1 26 17 a14 14 0 0 1 -2 20 z" fill="{fill}" stroke="{c}" stroke-width="2.5"/></g>'
    return o+(text(x,y+6,label,13,T,weight=600) if label else "")+(text(x,y+40*s,sub,12,M) if sub else "")
def _lab(x,y,label,sub):
    o=""
    if label: o+=text(x,y,label,13,T,weight=600)
    if sub: o+=text(x,y+16,sub,11.5,M,mono=True)
    return o
def caption(w,y,s):
    return text(w/2,y,s,13,M,italic=True)

F={}
# 1 Devices overview
def devices():
    W,H=960,420; b=[text(W/2,38,"Network devices and their icons",19,weight=700)]
    items=[(router,"Router","Connects networks (Layer 3)"),(switch,"Layer 2 switch","Connects devices in a LAN"),(l3switch,"Layer 3 switch","Switching + routing"),(firewall,"Firewall","Filters traffic by policy"),
           (ap,"Access point","Wi-Fi for wireless clients"),(wlc,"WLC","Manages many APs"),(server,"Server","Provides services"),(pc,"PC / laptop","End device (endpoint)")]
    for i,(fn,name,desc) in enumerate(items):
        col=i%4; row=i//4; x=120+col*240; y=110+row*160
        b.append(box(x-105,y-48,210,140,S,B))
        b.append(fn(x,y+2,1.15))
        b.append(text(x,y+56,name,14.5,weight=700)); b.append(text(x,y+76,desc,12.5,M))
    return svg(W,H,b)
F["ccna-devices-overview"]=devices
# 2 Switch and router hardware
def hardware():
    W,H=960,562; b=[text(W/2,38,"What a switch and a router look like from the front",19,weight=700)]
    # switch chassis
    x0,y0=60,80; b.append(box(x0,y0,840,96,"#2a3330","#2a3330",8))
    b.append(text(x0+18,y0+24,"ACCESS SWITCH · 24 PORTS",11,"#cfd8d3",anchor="start",weight=600))
    for i in range(12):
        for r in range(2):
            px=x0+150+i*42; py=y0+30+r*30
            b.append(box(px,py,32,24,"#111816","#4b5a55",3,1.2)); b.append(f'<rect x="{px+9}" y="{py+3}" width="14" height="5" fill="#4b5a55"/>')
    for i in range(2):
        px=x0+680+i*52; b.append(box(px,y0+40,40,22,"#111816","#4b5a55",3,1.2)); b.append(text(px+20,y0+80,"SFP",9,"#cfd8d3"))
    b.append(box(x0+790,y0+40,34,24,"#0f3d63","#2563eb",3,1.2)); b.append(text(x0+807,y0+80,"CON",9,"#cfd8d3"))
    for i,c in enumerate(["#34d399","#34d399","#f59e0b"]): b.append(f'<circle cx="{x0+40+i*18}" cy="{y0+58}" r="4" fill="{c}"/>')
    b+= [arrow(x0+300,y0+150,x0+300,y0+92,M),text(x0+300,y0+170,"Access ports (Fa0/1–24): PCs, phones, APs",13,M),
         arrow(x0+705,y0+150,x0+705,y0+92,M),text(x0+690,y0+170,"Uplinks (Gi0/1–2, SFP)",13,M),
         arrow(x0+807,y0+180,x0+807,y0+92,M),text(x0+807,y0+198,"Console",13,M),
         arrow(x0+58,y0+130,x0+58,y0+70,M),text(x0+30,y0+148,"Status LEDs",13,M,anchor="start")]
    # router
    x0,y0=60,310; b.append(box(x0,y0,840,96,"#2a3330","#2a3330",8))
    b.append(text(x0+18,y0+24,"BRANCH ROUTER",11,"#cfd8d3",anchor="start",weight=600))
    for i,lab in enumerate(["G0/0","G0/1","G0/2"]):
        px=x0+180+i*60; b.append(box(px,y0+36,40,28,"#111816","#4b5a55",3,1.2)); b.append(f'<rect x="{px+12}" y="{y0+40}" width="16" height="6" fill="#4b5a55"/>'); b.append(text(px+20,y0+80,lab,10,"#cfd8d3",mono=True))
    b.append(box(x0+420,y0+28,230,48,"#1b2321","#4b5a55",4,1.2)); b.append(text(x0+535,y0+57,"Expansion slot (NIM)",11,"#cfd8d3"))
    b.append(box(x0+690,y0+38,34,24,"#0f3d63","#2563eb",3,1.2)); b.append(text(x0+707,y0+80,"CON",9,"#cfd8d3"))
    b.append(box(x0+740,y0+38,30,24,"#111816","#4b5a55",3,1.2)); b.append(text(x0+755,y0+80,"AUX",9,"#cfd8d3"))
    b.append(box(x0+786,y0+42,22,16,"#111816","#4b5a55",3,1.2)); b.append(text(x0+797,y0+80,"USB",9,"#cfd8d3"))
    b+= [arrow(x0+240,y0+150,x0+240,y0+92,M),text(x0+240,y0+170,"Routed interfaces: one subnet each",13,M),
         arrow(x0+535,y0+150,x0+535,y0+84,M),text(x0+535,y0+170,"Module slot: WAN or more ports",13,M),
         arrow(x0+725,y0+180,x0+722,y0+92,M),text(x0+740,y0+198,"Console / AUX: out-of-band access",13,M)]
    b.append(caption(W,546,"Generic drawings: real models differ, but the parts are the same."))
    return svg(W,H,b)
F["ccna-switch-router-hardware"]=hardware
# 3 Three-tier and two-tier
def tiers():
    W,H=960,470; b=[text(W/2,36,"Campus designs: three-tier and two-tier (collapsed core)",19,weight=700)]
    def side(x0, three):
        o=[box(x0,58,440,380,S,B)]
        o.append(text(x0+220,86,"Three-tier" if three else "Two-tier (collapsed core)",15,weight=700))
        ys=[140,240,340] if three else [None,170,320]
        cores=[x0+150,x0+290]
        dist=[x0+150,x0+290]
        acc=[x0+70,x0+170,x0+270,x0+370]
        if three:
            for c in cores:
                for d in dist: o.append(line(c,ys[0],d,ys[1]))
            o.append(line(cores[0],ys[0],cores[1],ys[0],G,3))
        for d in dist:
            for a_ in acc: o.append(line(d,ys[1],a_,ys[2]))
        o.append(line(dist[0],ys[1],dist[1],ys[1],G,3))
        if three:
            for c in cores: o.append(l3switch(c,ys[0],0.9))
            o.append(text(x0+28,ys[0]+5,"Core",13,M,anchor="start",weight=600))
        for d in dist: o.append(l3switch(d,ys[1],0.9))
        o.append(text(x0+28,ys[1]+5,"Distribution" if three else "Core +",13,M,anchor="start",weight=600))
        if not three: o.append(text(x0+28,ys[1]+22,"distribution",13,M,anchor="start",weight=600))
        for a_ in acc: o.append(switch(a_,ys[2],0.8))
        o.append(text(x0+28,ys[2]+40,"Access",13,M,anchor="start",weight=600))
        return o
    b+=side(30,True)+side(490,False)
    b.append(caption(W,458,"Every access switch has an uplink to both distribution switches, so one failure doesn't cut it off."))
    return svg(W,H,b)
F["ccna-three-tier-two-tier"]=tiers
# 4 Spine-leaf
def spineleaf():
    W,H=960,408; b=[text(W/2,36,"Spine-leaf data center",19,weight=700)]
    sp=[330,630]; lf=[150,370,590,810]
    for s_ in sp:
        for l in lf: b.append(line(s_,110,l,240,G,2.2))
    for i,s_ in enumerate(sp): b.append(l3switch(s_,110,1)); b.append(text(s_,82,f"Spine {i+1}",13,weight=600))
    for i,l in enumerate(lf):
        b.append(l3switch(l,240,1,label=f"Leaf {i+1}"))
        b.append(line(l-25,262,l-25,300)); b.append(line(l+25,262,l+25,300))
        b.append(server(l-25,320,0.6)); b.append(server(l+25,320,0.6))
    b.append(caption(W,372,"Every leaf connects to every spine; spines never connect to each other, and neither do leaves."))
    b.append(caption(W,390,"So any server reaches any other in the same number of hops."))
    return svg(W,H,b)
F["ccna-spine-leaf"]=spineleaf
# 5 Cabling
def cabling():
    W,H=960,520; b=[text(W/2,36,"Copper and fiber cabling",19,weight=700)]
    b.append(box(30,56,440,440,S,B)); b.append(text(250,84,"UTP copper with RJ45 (T568B colours)",15,weight=700))
    cols=["#f6c48b","#f08a24","#a7e3b0","#2f6fdc","#bcd3f7","#36a852","#e9c3a5","#7a4b22"]
    names=["W/O","O","W/G","Bl","W/Bl","G","W/Br","Br"]
    def plug(x,y,order,title):
        o=[box(x,y,150,70,"#e8eeeb","#9aa8a1",6)]
        for i,ci in enumerate(order):
            o.append(f'<rect x="{x+10+i*17}" y="{y+8}" width="12" height="40" rx="2" fill="{cols[ci]}" stroke="#6b7670" stroke-width="0.8"/>')
            o.append(text(x+16+i*17,y+62,str(i+1),9.5,M))
        o.append(text(x+75,y-10,title,12.5,weight=600))
        return o
    b+=plug(70,130,[0,1,2,3,4,5,6,7],"End A: T568B")+plug(290,130,[0,1,2,3,4,5,6,7],"End B: T568B")
    b.append(text(250,232,"Straight-through: both ends the same.",13,T))
    b.append(text(250,250,"PC ↔ switch, router ↔ switch",12.5,M))
    b+=plug(70,290,[0,1,2,3,4,5,6,7],"End A: T568B")+plug(290,290,[2,5,0,3,4,1,6,7],"End B: T568A")
    b.append(text(250,392,"Crossover: pins 1↔3 and 2↔6 swapped.",13,T))
    b.append(text(250,410,"Like devices: switch ↔ switch, PC ↔ PC",12.5,M))
    b.append(text(250,446,"Auto-MDIX on modern ports makes either cable work.",12.5,G,weight=600))
    b.append(text(250,470,"100 m maximum for twisted pair Ethernet.",12.5,M))
    # fiber
    b.append(box(490,56,440,440,S,B)); b.append(text(710,84,"Fiber optic",15,weight=700))
    def fibre(y,core,title,sub,col):
        o=[f'<rect x="530" y="{y}" width="230" height="44" rx="22" fill="#f8d7a8" stroke="#b9895a"/>',f'<rect x="530" y="{y+22-core/2}" width="230" height="{core}" fill="{col}"/>']
        o.append(text(790,y+18,title,13.5,anchor="start",weight=700)); o.append(text(790,y+36,sub,12,M,anchor="start"))
        return o
    b+=fibre(120,6,"Single-mode","9 µm core, laser",BL)
    b+=fibre(190,18,"Multimode","50 or 62.5 µm core",A)
    b.append(text(710,270,"Single-mode: kilometres. Multimode: hundreds of metres.",12.5,M))
    # connectors
    def lc(x,y):
        return box(x,y,22,46,"#dfe7e3","#7b8a83",4)+box(x+28,y,22,46,"#dfe7e3","#7b8a83",4)+f'<circle cx="{x+11}" cy="{y+40}" r="3" fill="{BL}"/><circle cx="{x+39}" cy="{y+40}" r="3" fill="{BL}"/>'
    def sc(x,y):
        return box(x,y,34,48,"#dfe7e3","#7b8a83",3)+box(x+40,y,34,48,"#dfe7e3","#7b8a83",3)+f'<circle cx="{x+17}" cy="{y+40}" r="3.5" fill="{BL}"/><circle cx="{x+57}" cy="{y+40}" r="3.5" fill="{BL}"/>'
    b.append(lc(560,310)); b.append(text(585,380,"LC (small)",12.5,weight=600))
    b.append(sc(680,308)); b.append(text(717,380,"SC (square)",12.5,weight=600))
    b.append(box(820,318,70,34,"#d8e1dc","#7b8a83",4)); b.append(box(806,326,16,18,"#b7c3bd","#7b8a83",2)); b.append(text(855,380,"SFP module",12.5,weight=600))
    b.append(text(710,420,"Fiber ignores electrical interference and",12.5,M)); b.append(text(710,438,"needs a matching transceiver at each end.",12.5,M))
    return svg(W,H,b)
F["ccna-cabling"]=cabling
# 6 Virtualization
def virt():
    W,H=960,528; b=[text(W/2,36,"Virtual machines, the virtual switch and the physical network",19,weight=700)]
    b.append(box(40,60,560,400,S,B)); b.append(text(320,86,"One physical server",14,weight=700))
    for i,name in enumerate(["VM 1 · web","VM 2 · database","VM 3 · mail"]):
        x=70+i*175; b.append(box(x,104,155,96,"#ffffff",G,8,2)); b.append(text(x+77,130,name,13,weight=600))
        b.append(text(x+77,150,"guest OS + app",11.5,M)); b.append(box(x+50,166,55,22,GL,G,4,1.5)); b.append(text(x+77,182,"vNIC",11,G,weight=600))
        b.append(line(x+77,188,x+77,250,G,2))
    b.append(box(70,250,505,46,BLL,BL,8,2)); b.append(text(322,279,"Virtual switch (vSwitch)",13.5,BL,weight=700))
    b.append(box(70,316,505,46,PL,P,8,2)); b.append(text(322,345,"Hypervisor (Type 1: runs directly on the hardware)",13.5,P,weight=700))
    b.append(box(70,382,505,44,"#eef1f0","#9aa8a1",8)); b.append(text(322,409,"Hardware: CPU · RAM · disks · two physical NICs",13,T,weight=600))
    for nx in [230,420]:
        b.append(box(nx-30,420,60,22,"#ffffff","#5f6b66",4,1.5)); b.append(text(nx,436,"NIC",11,weight=600))
    b.append(f'<path d="M230 442 V478 H660 V250 H700" fill="none" stroke="{M}" stroke-width="2.2"/>')
    b.append(f'<path d="M420 442 V466 H640 V370 H700" fill="none" stroke="{M}" stroke-width="2.2"/>')
    b.append(switch(740,250,1,label="Switch A")); b.append(switch(740,370,1,label="Switch B"))
    b.append(text(790,130,"Two NICs to two",12.5,M,anchor="start")); b.append(text(790,147,"switches: no single",12.5,M,anchor="start")); b.append(text(790,164,"point of failure",12.5,M,anchor="start"))
    b.append(caption(W,510,"The VMs' traffic is switched inside the server, then leaves through the physical NICs."))
    return svg(W,H,b)
F["ccna-virtualization"]=virt
# 7 OSI vs TCP/IP
def osi():
    W,H=960,470; b=[text(W/2,36,"The OSI and TCP/IP models side by side",19,weight=700)]
    osi_=["7 Application","6 Presentation","5 Session","4 Transport","3 Network","2 Data Link","1 Physical"]
    cols=[G,G,G,BL,P,A,R]
    for i,n in enumerate(osi_):
        y=64+i*52; b.append(box(60,y,250,44,"#ffffff",cols[i],8,2)); b.append(text(185,y+28,n,14,weight=600))
    tcp=[("Application",0,3),("Transport",3,1),("Internet",4,1),("Link",5,2)]
    for n,s0,c in tcp:
        y=64+s0*52; h=c*52-8; b.append(box(390,y,230,h,S,cols[s0],8,2)); b.append(text(505,y+h/2+5,n,14,weight=600))
    pdus=[("Data",0,3,"HTTP, DNS, SSH, DHCP"),("Segment / datagram",3,1,"TCP, UDP · ports"),("Packet",4,1,"IPv4, IPv6 · IP addresses"),("Frame / bits",5,2,"Ethernet, Wi-Fi · MAC addresses")]
    for n,s0,c,ex in pdus:
        y=64+s0*52+(c*52-8)/2; b.append(text(650,y,n,13.5,anchor="start",weight=700)); b.append(text(650,y+18,ex,12.5,M,anchor="start"))
    b.append(text(185,442,"OSI (7 layers)",13,M,weight=600)); b.append(text(505,442,"TCP/IP (4 layers)",13,M,weight=600)); b.append(text(740,442,"Unit of data and examples",13,M,weight=600))
    return svg(W,H,b)
F["ccna-osi-tcpip"]=osi
# 8 Ethernet frame
def frame():
    W,H=960,250; b=[text(W/2,36,"An Ethernet II frame",19,weight=700)]
    parts=[("Preamble + SFD","8 bytes",110,"#eef1f0"),("Destination MAC","6",120,GL),("Source MAC","6",120,GL),("Type","2",70,BLL),("Data (payload)","46–1500",280,"#ffffff"),("FCS","4",80,AL)]
    x=60
    for n,sz,w,fill in parts:
        b.append(box(x,70,w,64,fill,"#7b8a83",4,1.5)); b.append(text(x+w/2,100,n,13,weight=600)); b.append(text(x+w/2,120,sz,12,M,mono=True)); x+=w
    notes=[(180+60,"Where it's going (switches read this)"),(300+60,"Who sent it (switches learn this)"),(395+60,"0x0800 IPv4 · 0x86DD IPv6 · 0x0806 ARP"),(790+60-20,"Error check (CRC)")]
    b.append(text(240,170,"Switches read the destination and learn the source MAC.",13,M))
    b.append(text(480+60-40,200,"Type says what is inside: 0x0800 IPv4, 0x86DD IPv6, 0x0806 ARP.",13,M))
    b.append(text(870,170,"FCS: error check",13,M))
    return svg(W,H,b)
F["ccna-ethernet-frame"]=frame
def trunk():
    W,H=960,400; b=[text(W/2,36,"VLANs across a trunk with 802.1Q tags",19,weight=700)]
    b.append(line(320,150,640,150,G,4))
    b.append(switch(300,150,1.2)); b.append(switch(660,150,1.2)); b.append(text(300,118,"SW1",13,weight=700)); b.append(text(660,118,"SW2",13,weight=700))
    b.append(text(480,140,"Trunk (802.1Q)",13,G,weight=700))
    # tagged frames on trunk
    for i,(v,c) in enumerate([("10",BL),("20",A)]):
        x=400+i*90; b.append(box(x,162,70,26,"#ffffff",c,4,1.6)); b.append(box(x+22,162,24,26,c,c,0)); b.append(text(x+34,180,v,11.5,"#ffffff",weight=700))
    b.append(text(480,212,"Each frame carries a 4-byte tag with its VLAN ID",12.5,M))
    for side,sx in [(0,300),(1,660)]:
        for j,(v,c,name) in enumerate([("10",BL,"Sales"),("20",A,"HR")]):
            px=sx-70+j*140; b.append(line(sx,168,px,282,c,2.5)); b.append(pc(px,300,0.9,c,label=f"{name} · VLAN {v}"))
    b.append(text(480,360,"Access ports carry one VLAN, untagged. The trunk carries many VLANs, tagged",13,M))
    b.append(text(480,378,"(except the native VLAN, which is sent untagged and must match at both ends).",13,M))
    return svg(W,H,b)
F["ccna-vlans-trunk"]=trunk
def roas():
    W,H=960,452; b=[text(W/2,36,"Router-on-a-stick: one cable, one subinterface per VLAN",19,weight=700)]
    b.append(line(480,120,480,230,G,4))
    b.append(router(480,100,1.2,label=None))
    b.append(box(560,62,300,84,S,B)); b.append(lines(575,86,["G0/0.10  192.168.10.1/24  dot1Q 10","G0/0.20  192.168.20.1/24  dot1Q 20"],12.5,T,"start",22,mono=True)); b.append(text(575,134,"(G0/0 itself: no IP address)",12,M,anchor="start"))
    b.append(text(395,104,"R1",14,weight=700))
    b.append(text(495,180,"Trunk",13,G,anchor="start",weight=700))
    b.append(switch(480,250,1.2,label="S1"))
    for j,(v,c,x) in enumerate([("10",BL,330),("20",A,630)]):
        b.append(line(480,262,x,330,c,2.5)); b.append(pc(x,350,0.9,c,label=f"VLAN {v}",sub=f"gw 192.168.{v}.1"))
    b.append(text(480,436,"Traffic between VLANs goes up the trunk to the router and back down with a different tag.",13,M))
    return svg(W,H,b)
F["ccna-router-on-a-stick"]=roas
def etherchannel():
    W,H=960,330; b=[text(W/2,36,"EtherChannel: two links become one logical port",19,weight=700)]
    b.append(box(40,60,420,240,S,B)); b.append(text(250,86,"Without EtherChannel",14,weight=700))
    b.append(switch(120,180,1.1,label="SW1")); b.append(switch(380,180,1.1,label="SW2"))
    b.append(line(155,170,345,170,G,3)); b.append(line(155,190,345,190,R,3,"7 6"))
    b.append(text(250,160,"Forwarding",12,G,weight=600)); b.append(text(250,212,"Blocked by STP",12,R,weight=600))
    b.append(text(250,262,"Half the bandwidth sits unused.",13,M))
    b.append(box(500,60,420,240,S,B)); b.append(text(710,86,"With EtherChannel (Port-channel 1)",14,weight=700))
    b.append(switch(580,180,1.1,label="SW1")); b.append(switch(840,180,1.1,label="SW2"))
    b.append(f'<ellipse cx="710" cy="180" rx="95" ry="26" fill="none" stroke="{G}" stroke-width="2" stroke-dasharray="5 4"/>')
    b.append(line(615,172,805,172,G,3)); b.append(line(615,188,805,188,G,3))
    b.append(text(710,140,"Po1 · LACP",13,G,weight=700))
    b.append(text(710,248,"Both links forward; STP sees one port.",13,M)); b.append(text(710,266,"If one link fails, traffic stays on the other.",13,M))
    return svg(W,H,b)
F["ccna-etherchannel"]=etherchannel
def stp():
    W,H=960,466; b=[text(W/2,36,"Spanning tree port roles in a triangle",19,weight=700)]
    S1=(480,150); S2=(270,330); S3=(690,330)
    b.append(line(*S1,*S2,G,3)); b.append(line(*S1,*S3,G,3)); b.append(line(S2[0]+30,S2[1],S3[0]-130,S3[1],G,3)); b.append(line(S3[0]-130,S3[1],S3[0]-30,S3[1],R,3,"7 6"))
    b.append(switch(*S1,1.2)); b.append(text(480,96,"SW1 · root bridge",13,weight=700)); b.append(text(480,114,"priority 24576",11.5,M,mono=True)); b.append(switch(*S2,1.2,label="SW2",sub="priority 32768")); b.append(switch(*S3,1.2,label="SW3",sub="priority 32768"))
    def tag(x,y,s,c): return pill(x,y,s,{G:GL,R:RL,BL:BLL}[c],c,11.5,8)
    b+= [tag(415,206,"DP",BL),tag(545,206,"DP",BL),tag(325,282,"RP",G),tag(635,282,"RP",G),tag(345,350,"DP",BL),tag(595,350,"ALT (blocked)",R)]
    b.append(text(480,430,"RP = root port (best path to the root) · DP = designated port (forwards onto the link) · ALT = alternate (blocked)",12.5,M))
    b.append(text(480,448,"All the root bridge's ports are designated. The blocked port stops the loop, and takes over if a link fails.",12.5,M))
    return svg(W,H,b)
F["ccna-stp-roles"]=stp
def wireless():
    W,H=960,420; b=[text(W/2,36,"Autonomous APs and lightweight APs with a WLC",19,weight=700)]
    b.append(box(30,60,430,320,S,B)); b.append(text(245,86,"Autonomous",14,weight=700))
    b.append(switch(245,150,1)); b.append(text(245,124,"Switch",13,weight=600))
    for x in [150,340]:
        b.append(line(245,165,x,240)); b.append(ap(x,250,1,label="AP",sub="own config"))
    b.append(text(245,350,"Each AP is configured and managed on its own.",13,M))
    b.append(box(500,60,430,320,S,B)); b.append(text(715,86,"Lightweight (split-MAC)",14,weight=700))
    b.append(wlc(840,150,1)); b.append(text(840,124,"WLC",13,weight=600)); b.append(switch(640,150,1)); b.append(text(640,124,"Switch",13,weight=600))
    b.append(line(675,150,805,150,M,2.5)); b.append(text(740,140,"trunk",11.5,M))
    for x in [590,760]:
        b.append(line(640,165,x,240)); b.append(ap(x,250,1,label="LAP"))
        b.append(f'<path d="M{x+8} 232 Q 800 190 832 168" fill="none" stroke="{P}" stroke-width="2.2" stroke-dasharray="6 4"/>')
    b.append(text(842,215,"CAPWAP tunnels",12,P,weight=600))
    b.append(text(715,330,"The WLC manages every AP (config, RF, roaming);",13,M)); b.append(text(715,348,"the APs handle the radio and send traffic in CAPWAP.",13,M))
    b.append(text(W/2,405,"CAPWAP uses UDP 5246 (control) and 5247 (data).",12.5,M,italic=True))
    return svg(W,H,b)
F["ccna-wireless-architectures"]=wireless
def drbdr():
    W,H=960,360; b=[text(W/2,36,"OSPF on a shared LAN: DR and BDR",19,weight=700)]
    b.append(line(140,200,820,200,M,4))
    rs=[(200,"R1","priority 1","DROTHER"),(380,"R2","priority 1","BDR"),(560,"R3","priority 100","DR"),(740,"R4","priority 0","never DR")]
    for x,n,p,role in rs:
        b.append(line(x,140,x,200,M,2.5)); b.append(router(x,118,1)); b.append(text(x,84,n,13.5,weight=700))
        c={"DR":G,"BDR":BL}.get(role,M)
        b.append(pill(x,236,role,{G:GL,BL:BLL}.get(c,S),c,12,9)); b.append(text(x,268,p,12,M,mono=True))
    b.append(text(480,310,"Every router forms a full adjacency only with the DR and BDR (224.0.0.6); DROTHERs stay 2-WAY with each other.",12.5,M))
    b.append(text(480,330,"Highest priority wins, then highest router ID. Priority 0 never becomes DR. The election isn't pre-emptive.",12.5,M))
    return svg(W,H,b)
F["ccna-ospf-dr-bdr"]=drbdr
def hsrp():
    W,H=960,380; b=[text(W/2,36,"HSRP: two routers share one virtual gateway",19,weight=700)]
    b.append(cloud(480,90,1,label="WAN / internet"))
    for x,n,state,ip,pr,c in [(250,"R1","Active",".2","priority 110","G"),(710,"R2","Standby",".3","priority 100","B")]:
        b.append(line(x,120,440 if x<480 else 520,104,M,2))
        b.append(router(x,150,1.1)); b.append(text(x,196,f"{n} · 192.168.1{ip}",13,weight=700)); b.append(text(x,214,pr,12,M,mono=True))
        b.append(pill(x,236,state,GL if c=="G" else BLL,G if c=="G" else BL,12,9))
        b.append(line(x,255,480,300,M,2))
    b.append(box(370,140,220,52,"#ffffff",G,10,2,"6 4")); b.append(text(480,162,"Virtual IP 192.168.1.1",13,G,weight=700)); b.append(text(480,180,"virtual MAC 0000.0c07.ac01",11.5,M,mono=True))
    b.append(switch(480,310,1))
    b.append(pc(380,345,0.7)); b.append(pc(580,345,0.7)); b.append(line(455,318,395,335)); b.append(line(505,318,565,335))
    b.append(text(160,350,"Hosts use 192.168.1.1 as their gateway.",12.5,M)); b.append(text(800,350,"If R1 fails, R2 takes over the virtual IP.",12.5,M))
    return svg(W,H,b)
F["ccna-hsrp"]=hsrp
def nat():
    W,H=960,338; b=[text(W/2,36,"PAT: many inside hosts share one public address",19,weight=700)]
    b.append(box(30,64,300,230,S,B)); b.append(text(180,88,"Inside (private)",13,weight=700))
    b.append(line(112,118,364,180)); b.append(line(112,218,364,180))
    b.append(pc(90,122,0.9,label="PC1",sub="192.168.1.10")); b.append(pc(90,222,0.9,label="PC2",sub="192.168.1.11"))
    b.append(router(400,180,1.2,label="R1",sub="NAT overload"))
    b.append(text(340,170,"in",11.5,M,weight=600)); b.append(text(462,170,"out",11.5,M,weight=600))
    b.append(line(436,180,610,180,M,2.5)); b.append(text(523,170,"203.0.113.2",12,M,mono=True))
    b.append(cloud(690,180,1.1,label="Internet")); b.append(server(860,180,0.9,label="8.8.8.8"))
    b.append(line(740,180,840,180))
    b.append(box(470,226,460,78,"#ffffff",B,8));
    b.append(text(486,248,"Inside local",12,M,anchor="start",weight=600)); b.append(text(700,248,"Inside global",12,M,anchor="start",weight=600))
    b.append(lines(486,268,["192.168.1.10:51000","192.168.1.11:51000"],12,T,"start",18,mono=True)); b.append(lines(700,268,["203.0.113.2:51000","203.0.113.2:51001"],12,T,"start",18,mono=True))
    b.append(text(W/2,322,"The router tells the conversations apart by port number.",12.5,M,italic=True))
    return svg(W,H,b)
F["ccna-nat-pat"]=nat
def ipsec():
    W,H=960,300; b=[text(W/2,36,"Site-to-site IPsec VPN",19,weight=700)]
    b.append(box(30,70,220,180,S,B)); b.append(text(140,94,"Head office",13,weight=700)); b.append(server(100,160,0.8)); b.append(pc(180,170,0.8))
    b.append(box(710,70,220,180,S,B)); b.append(text(820,94,"Branch",13,weight=700)); b.append(pc(780,170,0.8)); b.append(pc(860,170,0.8))
    b.append(router(300,160,1.1,label="VPN gateway")); b.append(router(660,160,1.1,label="VPN gateway"))
    b.append(cloud(480,160,1.25,label="Internet"))
    b.append(f'<path d="M335 152 C 420 110, 540 110, 625 152" fill="none" stroke="{G}" stroke-width="10" stroke-opacity="0.25"/>')
    b.append(f'<path d="M335 152 C 420 110, 540 110, 625 152" fill="none" stroke="{G}" stroke-width="2.5" stroke-dasharray="7 5"/>')
    b.append(text(480,104,"Encrypted tunnel (ESP)",13,G,weight=700))
    b.append(text(480,268,"Traffic between the sites is encrypted, authenticated and checked for tampering on its way across the internet.",12.5,M))
    return svg(W,H,b)
F["ccna-ipsec-site-to-site"]=ipsec
def sdn():
    W,H=960,430; b=[text(W/2,36,"Controller-based networking and its APIs",19,weight=700)]
    b.append(box(180,60,600,70,BLL,BL,10,2)); b.append(text(480,90,"Applications and scripts",14.5,BL,weight=700)); b.append(text(480,112,"automation, monitoring, ticketing",12.5,M))
    b.append(arrow(480,130,480,170,BL,2.5)); b.append(arrow(470,170,470,130,BL,2.5)); b.append(text(500,156,"Northbound API (REST, JSON)",12.5,BL,anchor="start",weight=600))
    b.append(box(180,172,600,80,PL,P,10,2)); b.append(text(480,204,"Controller (control plane, centralised)",14.5,P,weight=700)); b.append(text(480,228,"keeps the view of the whole network and pushes policy",12.5,M))
    b.append(arrow(480,252,480,292,P,2.5)); b.append(arrow(470,292,470,252,P,2.5)); b.append(text(500,278,"Southbound API (NETCONF, RESTCONF, OpenFlow)",12.5,P,anchor="start",weight=600))
    for i,x in enumerate([240,400,560,720]):
        (switch if i%2==0 else router)(x,330,1)
        b.append((switch if i%2==0 else router)(x,330,1))
    b.append(text(480,385,"Devices keep the data plane: they forward the traffic.",13,M))
    b.append(text(480,405,"Management plane: how you configure them. Control plane: how they decide. Data plane: forwarding.",12.5,M))
    return svg(W,H,b)
F["ccna-controller-based"]=sdn

def minify(s):
    s=re.sub(r"(\d+\.\d{2,})", lambda m: ("%.1f"%float(m.group(1))).rstrip("0").rstrip("."), s)
    s=s.replace(' stroke-opacity="1"','').replace(' font-weight="400"','')
    return s

if __name__ == "__main__":
    out=os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","content","courses","ccna-networking-fundamentals","media")
    os.makedirs(out, exist_ok=True)
    for name,draw in F.items():
        with open(os.path.join(out,name+".svg"),"w",encoding="utf-8",newline="\n") as fh: fh.write(minify(draw())+"\n")
    print(f"Drew {len(F)} figures in {os.path.normpath(out)}")
