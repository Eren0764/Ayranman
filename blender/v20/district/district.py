"""AEGIS | Meridian district. Metres. Editable meshes use +Z up in Blender and +Y in game."""
# Only run in an isolated Blender instance with --background --factory-startup --python-exit-code 1.
import bpy
if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError('Use a clean background Blender process')
from pathlib import Path
src=Path(__file__).parent
exec((src/'helpers.py').read_text(encoding="utf-8"))
dark=mat('Ocean bronze','153a40',.46,.38)
cool=mat('Weathered copper','338781',.38,.33)
lime=mat('Polished edge','69b399',.46,.37)
brass=mat('Brass casting','c47b36',.58,.26)
gold=mat('Gilt','ffba58',.39,.31)
ink=mat('Midnight enamel','0c1b27')
glass=mat('Smoked glass','244361',.6,.24)
glass2=mat('Reflection','406486',.6,.22)
stone=mat('Limestone','bfae92')
gray=mat('Granite','716c65')
china=mat('Porcelain','fff2d6')
orange=mat('Harbour red','e64418',.28)
amber=mat('Safety orange','ff882b',.36)
shadow=mat('Red primer','932b15',.31)
def beam2(x1,y1,x2,y2,z,w,d,c):bar((x1,y1,z),(x2,y2,z),w,d,c)
def along(x,y,z,d,r,c,n=20):rod((x,y,z-d*.5),(x,y,z+d*.5),r*2,c,n)
def arch(z,r,width,depth,c,n=16):
    for i in range(n):
        a,b=i*pi/n,(i+1)*pi/n
        beam2(cos(a)*r,5.05+sin(a)*r,cos(b)*r,5.05+sin(b)*r,z,width,depth,c)
# River Street subway headhouse / riveted barrel vault.
box(0,.15,0,9,.30,13.2,gray)
box(0,.39,0,8.75,.19,12.88,stone)
box(0,2.52,0,8.34,4.27,12.36,ink)
box(0,4.49,0,9.12,.74,12.97,dark)
box(0,4.75,0,9.26,.105,13.12,gold)
box(0,4.96,0,9.43,.272,13.29,cool)
for s in (-1,1):
    for i in range(-2,3):
        z=i*2.452
        box(s*4.18,2.465,z,.045,2.9,2.25,glass if i%2 else glass2)
        box(s*4.23,2.45,z,.094,2.97,.087,gold)
        box(s*4.233,3.43,z,.111,.084,2.284,dark)
        box(s*4.223,3.83,z,.07,.07,2.25,frost)
    for i in range(6):
        z=(i-2.5)*2.452
        box(s*4.21,2.198,z,.343,3.89,.209,dark)
        box(s*4.384,2.198,z,.055,3.01,.087,cool)
        for y in (.774,3.936):box(s*4.21,y,z,.513,.219,.391,brass)
    box(s*4.22,.69,0,.316,.58,12.762,dark)
    box(s*4.29,1.02,0,.251,.079,12.768,gold)
    box(s*4.097,5.528,0,.788,.967,13.177,cool)
    box(s*4.142,6.019,0,.824,.141,13.269,lime)
    for i in range(5):box(s*4.496,5.205+i*.152,0,.123,.068,12.991,dark)
for i in range(14):
    a,b=i*pi/14,(i+1)*pi/14
    r=3.882
    beam2(cos(a)*r,5.05+sin(a)*r,cos(b)*r,5.05+sin(b)*r,0,.159,12.76,glass2 if i%3 else glass)
    box(cos(a)*r,5.05+sin(a)*r,0,.153,.213,12.768,cool)
for i in range(-2,3):arch(i*2.139,4.024,.179,.138,dark,14)
box(0,9.104,0,.748,.267,12.858,cool)
box(0,9.261,0,.43,.115,12.888,gold)
for s in (-1,1):
    # Gable with fanlight and gilded radiants.
    z=s*6.37
    for i in range(16):
        a,b=pi*i/16,pi*(i+1)/16
        add([(0,5.043,z),(4.03*cos(a),5.043+4.03*sin(a),z),(4.03*cos(b),5.043+4.03*sin(b),z)],[(0,1,2) if s>0 else (2,1,0)],glass if i%2 else glass2)
        beam2(0,5.04,3.992*cos(a),5.04+3.992*sin(a),z+s*.061,.094,.112,gold)
    for rad,w,c in [(4.021,.39,cool),(4.215,.107,gold),(3.745,.165,dark),(2.163,.098,brass)]:
        arch(s*6.523,rad,w,.294,c)
    along(0,6.52,s*6.692,.18,1.187,brass,24)
    along(0,6.52,s*6.815,.076,1.082,dark,24)
    for j in (-1,1):
        for k in (0,1,2):
            x=j*(.569+k*1.142)
            box(x,2.098,s*6.193,1.038,3.157,.081,glass if k<2 else glass2)
            box(x,1.571,s*6.265,1.081,.084,.085,gold)
            box(x-j*.364,1.845,s*6.337,.068,.715,.094,gold)
        x=j*3.897
        box(x,2.28,s*6.28,.639,4.022,.589,dark)
        box(x,2.38,s*6.58,.267,2.696,.074,cool)
        box(x,2.738,s*6.684,.285,.972,.269,frost)
        for y in (.627,3.864):box(x,y,s*6.327,.786,.359,.834,brass)
        for y in (2.241,3.246):box(x,y,s*6.69,.351,.103,.33,gold)
    box(0,.185,s*6.92,7.199,.263,.93,stone)
    box(0,.345,s*6.605,6.934,.095,.786,stone)
    box(0,4.51,s*6.684,8.98,1.149,.418,brass)
    box(0,4.51,s*6.925,8.822,.984,.124,dark)
    box(0,3.876,s*6.819,9.193,.168,.918,cool)
    box(0,3.778,s*6.916,6.843,.045,.256,frost)
# Articulated doors and side route panels, reflecting the lamp band above.
for s in (-1,1):
    for y,h,c in [(3.123,.086,gold),(3.572,.189,frost),(.673,.259,brass)]:
        box(0,y,s*6.264,6.821,h,.063,c)
    for i in range(-2,3):box(i*1.142,2.132,s*6.248,.064,3.271,.073,brass)
    for i in range(-2,3):
        box(s*4.242,1.517,i*2.452,.09,.052,2.253,brass)
    box(s*4.32,2.194,0,.151,2.269,4.969,dark)
    box(s*4.406,2.194,0,.071,2.132,4.781,gold)
    box(s*4.456,2.194,0,.054,2.021,4.656,black)
mesh('Headhouse',0)
# Quadrangular street clock, fluted shaft, copper finial.
for y,w,h,c in [(.114,3.98,.228,gray),(.324,3.692,.204,stone),(.657,3.27,.494,gray),(.963,3.368,.156,gold),(1.618,2.994,1.205,dark),(2.174,3.12,.224,cool),(2.373,2.88,.141,gold),(5.819,2.221,6.884,dark),(9.338,2.763,.292,brass),(9.531,3.157,.194,gold),(9.773,3.651,.327,cool),(11.536,3.272,3.392,ink),(13.293,3.731,.233,cool),(13.462,3.838,.12,gold)]:box(0,y,0,w,h,w,c)
for s in (-1,1):
    for t in (-1,1):
        box(1.141*s,5.576,1.141*t,.338,6.278,.338,cool)
        box(1.182*s,5.565,1.182*t,.324,5.386,.324,brass)
        box(1.538*s,11.551,1.538*t,.277,3.21,.277,brass)
        cyl(1.624*s,13.787,1.624*t,.431,.571,brass,8,.38)
    for i in range(-2,3):
        for x,z in [(i*.339,s*1.117),(s*1.117,i*.339)]:
            box(x,5.612,z,.118,5.732-abs(i)*.866,.118,gold if i==0 else cool)
    for x,z in [(0,s*1.511),(s*1.511,0)]:
        box(x,1.557,z,1.83 if not x else .05,.873,1.83 if not z else .05,brass)
        box(x*1.016,1.557,z*1.016,1.721 if not x else .057,.777,1.721 if not z else .057,ink)
        for k in (-1,1):
            box(x*1.053+k*.567*(not x),1.557,z*1.053+k*.567*(not z),.119,.119,.119,gold)
    for k in (-1,1):
        a,b = (k*.596,1.557+s*.27,1.595*s),(0,1.557-s*.271,1.595*s)
        bar(a,b,.074,.061,gold)
        bar((a[2],a[1],a[0]),(b[2],b[1],b[0]),.071,.058,gold)
    for offset,r,depth,c in [(1.674,1.541,.169,brass),(1.764,1.452,.092,gold),(1.836,1.381,.095,ink),(1.903,1.268,.065,china)]:
        along(0,11.536,s*offset,depth,r,c,28)
        rod((s*(offset-depth/2),11.536,0),(s*(offset+depth/2),11.536,0),2*r,c,28)
bar((0,8.61,0),(0,9.228,0),2.413,2.413,cool,4,1.164)
box(0,8.582,0,2.492,.124,2.492,gold)
bar((0,13.512,0),(0,15.587,0),3.676,3.676,cool,4,.171)
for s in (-1,1):
    for t in (-1,1):
        rod((s*1.808,13.533,t*1.808),(s*.302,15.607,t*.302),.122,gold,6)
    for x,z in [(0,1.812*s),(1.812*s,0)]: rod((x,13.533,z),(x*.155,15.607,z*.155),.082,lime,6)
cyl(0,15.728,0,.976,.31,dark)
cyl(0,15.912,0,.821,.166,gold)
cyl(0,16.392,0,.311,.927,brass,8,.258)
mesh('Horologium',-9)
# Rail crane. Steel open web trusses span the promenade without blocking the road.
for s in (-1,1):
    for t in (-1,1):
        box(3.42*s,.325,t*3.097,1.643,.66,1.462,ink)
        box(3.42*s,.764,t*3.097,1.729,.353,1.586,amber)
        bar((3.42*s,.878,t*3.097),(2.418*s,7.877,t*1.712),.791,.716,orange)
    box(3.42*s,.28,0,.351,.571,8.449,black)
    for t in (-1,1):
        bar((3.105*s,3.217,t*2.623),(0,7.718,t*1.712),.309,.309,shadow)
        bar((3.105*s,3.217,t*2.623),(2.418*s,7.718,0),.224,.224,amber)
        box(2.42*s,8.717,t*2.31,.128,.941,.128,amber)
    box(0,9.195,s*2.339,6.246,.112,.112,amber)
    box(0,8.762,s*2.339,.117,.92,.117,amber)
    box(3.151*s,9.195,0,.112,.112,4.729,amber)
    box(3.151*s,8.764,0,.117,.911,.117,amber)
box(0,7.853,0,6.539,.833,5.069,orange)
box(0,8.325,0,6.851,.163,5.247,ink)
cyl(0,8.827,0,3.914,1.117,black,16)
box(0,9.746,1.294,4.446,.994,8.117,orange)
box(0,10.628,3.836,4.548,1.641,3.827,shadow)
for z in (2.24,2.86,3.48,4.1,4.72,5.34):box(0,11.631,z,4.621,.378,.515,orange)
box(0,11.676,.074,3.869,2.959,3.009,amber)
box(0,12.493,-.041,3.918,1.449,2.992,glass)
box(0,13.311,0,4.107,.277,3.327,china)
for s in (-1,1):
    box(s*1.952,12.472,0,.085,1.5,.106,ink)
    box(s*1.129,12.472,-1.543,.109,1.5,.07,ink)
    bar((s*1.571,10.218,-2.16),(s*1.273,18.729,1.288),.331,.331,orange)
    bar((s*1.571,11.718,5.39),(s*1.273,18.729,1.288),.357,.357,amber)
    rod((s*1.28,18.69,1.29),(s*.762,18.091,-17.519),.104,black,5)
    rod((s*1.28,18.69,1.29),(s*1.175,15.083,-10.217),.105,black,5)
    def pt(i,j):return (s*(1.498-i*.076),10.02+i*.751+j*1.421,-2.712-i*1.662)
    for k in (0,1):bar(pt(0,k),pt(9,k),.236,.238,orange)
    for i in range(9):
        bar(pt(i,i%2),pt(i+1,1-i%2),.159,.162,amber)
        bar(pt(i,0),pt(i,1),.115,.115,orange)
        if s>0:bar(pt(i,1),(-pt(i,1)[0],)+pt(i,1)[1:],.164,.164,orange)
    rod((s*.371,17.356,-17.633),(s*.371,6.812,-17.633),.07,ink,5)
box(0,17.608,-17.639,2.088,1.469,.836,amber)
box(0,18.767,1.28,3.046,.381,.652,orange)
box(0,6.84,-17.633,1.269,.825,.706,orange)
for i in (-1,0,1):box(i*.361,6.86,-17.633,.131,.825,.729,ink)
cyl(0,6.196,-17.633,.344,.579,black)
for i in range(7):
    a,b=i*.607,i*.607+.607
    beam2(.504*sin(a),5.443+.504*cos(a),.504*sin(b),5.443+.504*cos(b),-17.633,.169,.236,amber)
# Hoist drums, non-slip bands, radiator louvers and service ladder.
for s in (-1,1):
    rod((s*.868,17.704,-17.628),(s*1.138,17.704,-17.628),1.084,black,12)
    rod((s*1.124,17.704,-17.628),(s*1.238,17.704,-17.628),.612,steel,12)
    for i in range(5):box(s*2.306,10.071+i*.257,3.884,.091,.119,3.269,black)
    box(s*2.244,9.642,1.295,.073,.309,7.815,china)
    box(s*3.271,7.869,0,.068,.608,4.815,amber)
    for i in range(8):
        bar((s*3.324,7.599,-2.253+i*.578),(s*3.324,8.136,-2.004+i*.578),.074,.271,ink)
    box(s*1.947,11.507,-.037,.147,.128,3.115,china)
for x in (2.028,2.862):box(x,4.127,2.593,.072,8.219,.096,black)
for i in range(17):box(2.445,.32+i*.472,2.61,.948,.076,.106,amber)
mesh('Lighterage',12)
exec((src/'export.py').read_text(encoding="utf-8"))
