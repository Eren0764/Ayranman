"""Build the AEGIS motion control rig and bake browser clips.

blender --background --factory-startup --threads 2 --python-exit-code 1 --python motion32.py
Supply "-- --rebake" after opening an edited AEGIS-Motion.blend to export its curves.
All timing is in percent of the corresponding pilot action.  Y is rig-up,
-Z is front. The armature's object rotates this frame into Blender Z-up.
"""
from pathlib import Path
from math import degrees, radians, pi
import base64
import sys
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent / "blender/v32/motion/AEGIS-Motion.blend"
# Pose format, in character space. Left yaw, roll, and wrist twist are mirrored.
#   phase / spine pitch, yaw, roll, compression (mm), R+L free knee drive
#   upper arm X Y Z / elbow / wrist X Y Z / glove closure (%)
#   R and L collar reach and elevation (mm)
REST = (-11, 2, 9, 17, -8, 89, 0, 54)
FOLD = (20, 19, 13, 118, -6, 73, -7, 96)
GUARD = (42, 17, 12, 113, -8, 78, -8, 94)
BACK = (-24, 15, 32, 83, -11, 79, -8, 98)
BRACE = (-12, 17, 25, 82, -11, 70, 0, 92)
READY = (55, 11, 18, 58, -99, 13, 131, 26)
EMIT = (86, 7, 3, 8, -93, 1, 168, 5)
LOW = (-24, 11, 33, 22, -35, 54, 4, 58)
OPEN = (-31, 12, 55, 19, -46, 43, 3, 24)
HOLD = (167, 5, 13, 22, -95, -10, 10, 14)
ZERO = (0,) * 8

def k(frame, body=(), right=REST, left=None, collar=()):
    return (frame, (*body, *((0,) * (6 - len(body)))), right,
            right if left is None else left, (*collar, *((0,) * (4 - len(collar)))))

def move(pose, **values):
    return tuple(values.get(key, value) for key, value in zip("xyzewtrg", pose))

# Push the active shoulder through the reticle first. The fingers uncurl
# before contact. The elbow gives way, then the shoulder and the trunk.
clips = {
    "pulse": [
        k(0, (-2, -2, 0), READY, BRACE),
        k(12, (-1, 5, 1), move(READY, x=77, e=25, g=6), BRACE, (9, 8, -4, 0)),
        k(21, (-2, 14, -2, 6, 1, 3), EMIT, BACK, (25, 14, -7, -4)),
        k(32, (1, 12, -3, 8, 3, 5), (72, 9, 7, 29, -106, 4, 160, 10), BACK, (3, 19, -4, -4)),
        k(46, (3, 6, -1, 12, 5, 3), move(EMIT, x=79, e=17, w=-99), BRACE, (-7, 8, 2, 0)),
        k(66, (0, 1, 1, 4, 1, 1), move(EMIT, x=83, e=14), BRACE, (5, 6, 0, 0)),
        k(84, (-1, 0), READY, FOLD),
        k(100, (), FOLD, FOLD)],
    "twin": [
        k(0, (-4, -2), READY, move(READY, x=47, z=28)),
        k(13, (-3, 5, -1, 13, 2, 4), move(EMIT, x=80, e=19), move(EMIT, x=76, e=22), (14, 9, 9, 8)),
        k(21, (-2, 2, -2, 8, 1, 3), EMIT, move(EMIT, y=5, z=6), (22, 14, 19, 13)),
        k(32, (2, 1, -3, 15, 5, 6), move(EMIT, x=71, z=11, e=33), move(EMIT, x=67, z=14, e=39), (-5, 18, -9, 14)),
        k(44, (6, -2, 1, 20, 6, 9), move(EMIT, x=73, z=14, e=28), move(EMIT, x=78, z=11, e=23), (-9, 11, -5, 8)),
        k(66, (0, 3, 1, 6), move(EMIT, x=81, e=19), EMIT, (9, 6, 14, 7)),
        k(88, (-2, 1), READY, move(READY, x=41, z=23)), k(100, (), FOLD)],
    "orb": [
        k(0, (-3, -6), READY, GUARD),
        k(18, (-4, 8, -2), move(EMIT, y=4, z=8, e=13, g=78), GUARD, (27, 16, -3, 3)),
        k(28, (1, 10, -5, 13, 2, 7), (69, 7, 10, 38, -92, 0, 152, 65), GUARD, (4, 21, 0, 1)),
        k(44, (7, -3, -4, 27, 7, 12), (53, 14, 21, 67, -84, 0, 133, 87), FOLD, (-17, 13, 11, -2)),
        k(67, (4, -5, -1, 14, 6, 4), (70, 10, 19, 32, -98, 3, 140, 62), BRACE, (-6, 5, 5, -1)),
        k(87, (-1, 3, 2, 5, 1, 0), READY, BRACE, (6, 1)),
        k(100, (), FOLD, BRACE)],
    "beam": [
        k(0, (-3, -3), READY, move(READY, x=43, z=30, e=80)),
        k(13, (-3, 4, -1, 8, 1, 3), EMIT, move(EMIT, x=78, e=17), (25, 18, 2, 6)),
        k(24, (0, 1, 1, 14, 3, 6), move(EMIT, x=79, e=19), EMIT, (8, 15, 23, 16)),
        k(38, (4, -3, 1, 18, 4, 9), move(EMIT, x=84, e=14), move(EMIT, x=79, e=20), (10, 6, 5, 10)),
        k(61, (1, 0, -1, 11, 1, 6), EMIT, move(EMIT, x=84, e=12), (17, 10, 12, 7)),
        k(100, (0, 2, -1, 9, 1, 6), move(EMIT, x=83, e=14), EMIT, (11, 9, 17, 10))],
    "rotary": [
        k(0, (0, -1), FOLD, LOW),
        k(13, (-7, 5, -3, 22, 3, 5), BRACE, move(GUARD, z=28, x=23), (0, -12, 10, 3)),
        k(28, (-2, -1, -5, 34, 3, 10), BACK, move(GUARD, x=19, e=88, z=31), (-13, -5, 13, 4)),
        k(52, (-6, 6, -3, 29, 0, 8), move(BRACE, x=-15, e=73), move(FOLD, z=25), (4, -8, 8, 4)),
        k(100, (-5, 5, -2, 25, 0, 7), BRACE, move(FOLD, z=21, e=99), (1, -11, 10, 3))],
    # Repeated, additive shoulder beats. Clocked by the actual firing delay.
    "cycle": [
        k(0, (), ZERO), k(17, (.6, -1.5, -.8), move(ZERO, x=-3, z=1, e=4), ZERO, (-7, 2)),
        k(38, (1, -1, -.6), move(ZERO, x=-2, e=2), move(ZERO, x=2, e=-1), (-5, 4, 2, -1)),
        k(74, (-.3, .5, .2), move(ZERO, x=1, e=-1), ZERO, (2, -1)), k(100, (), ZERO)],
    "flame": [
        k(0, (-5, 2), move(READY, z=31), READY),
        k(12, (-4, 4, -3, 13, 1, 6), move(EMIT, z=10, y=1), move(EMIT, z=12, y=0), (16, 10, 13, 6)),
        k(24, (4, -4, -4, 28, 4, 12), (69, -8, 16, 36, -109, 4, 154, 7), (77, -6, 12, 23, -100, 1, 165, 6), (-6, 18, 8, 13)),
        k(43, (2, -2, 1, 24, 4, 9), (82, -6, 9, 14, -97, 0, 162, 5), (76, -9, 12, 22, -102, 3, 163, 5), (16, 6, 4, 8)),
        k(71, (0, 3, -2, 17, 3, 8), (79, -9, 8, 21, -98, 2, 165, 6), (83, -8, 7, 14, -96, 2, 169, 5), (7, 5, 18, 11)),
        k(91, (-1, -2), READY, move(READY, x=68)), k(100, (), FOLD)],
    "fracture": [
        k(0, (), BRACE),
        k(13, (-6, -3, 3, 22, 7, 1), move(READY, x=19, z=38, e=99), move(READY, x=27, e=81), (-11, 0, 4, 6)),
        k(23, (-4, 1, 1, 24, 8, 4), move(READY, z=14), move(READY, x=61), (6, 10, 13, 15)),
        k(30, (-1, 0, -1, 8, 3, 6), move(EMIT, y=12), move(EMIT, y=12), (30, 12, 29, 12)),
        k(38, (7, -4, -2, 27, 5, 11), move(EMIT, x=66, z=18, e=39), move(EMIT, x=72, z=13, e=29), (-14, 16, -6, 14)),
        k(52, (3, -2, 2, 13, 5, 8), EMIT, move(EMIT, x=79, e=20), (16, 12, 9, 7)),
        k(68, (-1, 1), move(EMIT, x=79, e=19, z=14), EMIT, (6, 4, 11, 8)),
        k(82, (-2, 2), move(READY, z=32), READY), k(100, (), LOW)],
    "chest": [
        k(0), k(11, (-2, -4, 2, 7, 3, 1), BRACE, move(BRACE, x=6, z=33), (-6, 0, 9, 5)),
        k(25, (-12, -3, 3, 34, 11, 5), (23, 31, 14, 111, -21, 63, -8, 98), (26, 34, 18, 102, -27, 63, -10, 97), (18, 13, 24, 10)),
        k(35, (-8, 0, 0, 25, 9, 7), move(BRACE, x=10, z=34), move(BRACE, x=18, z=37), (5, 6, 11, 8)),
        k(42, (9, 1, -2, 4, 1, 6), LOW, move(LOW, x=-19, e=42), (-17, -6, -12, -9)),
        k(49, (15, 2, -3, 14, 2, 11), OPEN, move(OPEN, z=49, x=-37), (-25, 3, -24, 1)),
        k(61, (10, 1, -1, 12, 2, 8), move(LOW, z=41, g=40), move(LOW, x=-26, z=38), (-13, -6, -18, -6)),
        k(77, (9, -1, 1, 9, 1, 7), move(LOW, x=-18, z=43), move(LOW, z=44), (-12, -8, -15, -5)),
        k(87, (-3, -3, 2, 22, 4, 4), move(LOW, x=4, e=52), move(LOW, x=-8, e=40), (7, 2, 2, -3)),
        k(100)],
    "salvo": [
        k(0), k(17, (-5, -10, 4, 13, 5, 2), BACK, FOLD, (-10, -8, 13, -6)),
        k(32, (-9, -4, 2, 18, 9, 4), BRACE, move(FOLD, x=33, e=61), (4, -11, 8, -9)),
        *[k(37 + i*6.6, (-6, -4+sign*3, sign*2, 20, 6, 5),
            move(BRACE, x=-15+sign*4, e=89-sign*6), move(FOLD, x=33+sign*4, e=52+sign*6, z=24),
            (sign*7, -6-sign*5, -sign*7, -7+sign*5)) for i, sign in enumerate((1,-1,1,-1,1,-1))],
        k(77, (-10, -6, 1, 24, 10, 5), BACK, move(FOLD, x=29, e=80), (-7, -8, 10, -8)),
        k(89, (-3, -2, -2, 10, 3, 1), BRACE, BRACE), k(100)],
    "shock": [
        k(0, (-2,), FOLD), k(9, (-8, -7, 2, 25, 8, 3), move(FOLD, z=35), move(GUARD, z=33)),
        k(22, (4, 2, -2, 9, 2, 8), (20, 9, 86, 9, -61, -22, 0, 4), (-14, 8, 82, 13, -54, -17, 2, 7), (-14, 15, -16, 16)),
        k(36, (8, 5, -4, 11, 3, 12), (27, 7, 94, 6, -73, -15, 1, 4), (-19, 6, 87, 12, -62, -21, 1, 3), (-21, 18, -15, 12)),
        k(54, (3, 2, -1, 14, 2, 6), move(OPEN, x=8, z=78, g=9), move(OPEN, z=69, g=8)),
        k(78, (-4, -3, 2, 17, 4, 2), LOW, move(LOW, x=-15, e=43)), k(100)],
    "sweep": [
        k(0), k(11, (-10, -8, 0, 17), (37, 89, 78, 82, -4, 66, 3, 89), (37, 88, 68, 107, -4, 66, 3, 92), (7, 16, 8, -7)),
        k(17, (-4, -4), (26, 60, 86, 61, -29, 50, 2, 55), (21, 48, 83, 59, -35, 40, 4, 50)),
        k(23, (2, 8), (4, 3, 91, 6, -88, -3, 3, 9), (4, 3, 89, 6, -88, -3, 3, 9)),
        k(87, (2, 8), (4, 3, 91, 6, -88, -3, 3, 9), (4, 3, 89, 6, -88, -3, 3, 9)),
        k(93, (-5, 13), move(OPEN, x=-17, z=66), move(OPEN, x=18, z=63)), k(100, (), LOW, BRACE)],
    "shield": [
        k(0), k(16, (-4, 3, -2, 8, 4, 1), BACK, move(FOLD, z=23, x=13), (-6, -3, 5, 1)),
        k(37, (-8, -13, 4, 25, 11, 4), FOLD, (54, 26, 15, 92, -21, 59, 43, 77), (-9, 2, 24, 12)),
        k(52, (-4, -15, 5, 17, 8, 1), BRACE, (77, 7, 11, 34, -102, 25, 120, 10), (-11, -4, 31, 16)),
        k(71, (1, -5, 2, 9, 6, 1), LOW, (52, 16, 24, 60, -57, 34, 87, 17), (-6, -4, 10, 3)), k(100)],
    "tether": [
        k(0, (), LOW, READY), k(15, (-4, -6, 3, 7, 4, 1), BRACE, EMIT, (-7, -3, 22, 14)),
        k(36, (6, 3, 5, 12, 9, 2), BACK, move(READY, e=47), (-16, -5, -5, 10)),
        k(67, (1, -9, 2, 5, 3, 1), move(LOW, z=45), EMIT, (-8, -4, 15, 9)),
        k(100, (3, -5, 1, 5, 6, 2), LOW, move(EMIT, e=17), (-2, 1, 7, 3))],
    # Strikes intersect at 48%. The body turns before the forearm extends.
    # Negative relative yaw loads the striking side. Cross mirrors at playback.
    "punch": [
        k(0, (), GUARD, FOLD), k(17, (-5, -12, 4, 8, 3, 0), move(BACK, x=-4, e=106), GUARD, (-10, 4, 7, 0)),
        k(32, (-7, 9, 0), (42, 12, 19, 84, -8, 74, -17, 100), FOLD, (12, 13, -3, 1)),
        k(47, (-8, 26, -5), (95, 4, 7, 7, -2, 70, -37, 100), move(FOLD, x=9, e=102), (17, 11, -6, -1)),
        k(53, (-9, 28, -6), (97, 3, 5, 6, 0, 67, -42, 100), FOLD, (9, 10, -5, 0)),
        k(67, (-6, 14, -2, 8), (61, 8, 19, 55, -4, 75, -24, 97), GUARD, (-2, 7)),
        k(82, (-2, -3, 1), move(FOLD, x=29), GUARD), k(100, (), GUARD, FOLD)],
    "cross": [
        k(0, (), FOLD, GUARD), k(19, (-6, -24, 6, 12), BACK, GUARD, (-14, 1, 13, 3)),
        k(34, (-8, 13, -2, 6), (41, 5, 41, 81, -6, 75, -25, 99), FOLD, (14, 8, -6, 0)),
        k(48, (-11, 34, -7), (101, 9, 8, 6, 0, 76, -54, 100), move(FOLD, x=5), (23, 12, -9, 1)),
        k(56, (-8, 36, -4), (97, 12, 4, 10, 0, 81, -51, 100), move(FOLD, x=3), (11, 8, -11, 0)),
        k(75, (-3, 7, -2, 7), move(GUARD, x=51, e=82, z=27), FOLD),
        k(90, (-1, -3), FOLD, GUARD), k(100, (), FOLD, GUARD)],
    "kick": [
        k(0, (), GUARD, FOLD), k(22, (4, -12, 3), move(FOLD, x=35, z=28), GUARD, (4, 10, 10, 9)),
        k(39, (16, -24, 10), move(LOW, x=-27, e=38, g=85), move(GUARD, z=36, e=96), (-12, -5, 12, 7)),
        k(49, (23, -29, 13), move(OPEN, g=81), move(GUARD, x=35, z=47, e=72), (-21, -6, 7, 4)),
        k(65, (17, -15, 8), LOW, move(GUARD, z=29, e=85)),
        k(80, (3, 6, 1), BRACE, FOLD), k(100, (), GUARD, FOLD)],
    "uppercut": [
        k(0, (), FOLD, GUARD), k(21, (-13, -24, 8), move(BACK, x=-31, e=64), GUARD, (-17, -7, 12, 1)),
        k(34, (-6, 2, 3), (14, 11, 16, 77, -4, 80, 14, 100), FOLD, (6, -7, 1, -4)),
        k(48, (3, 23, -5), (87, 3, 8, 65, 1, 77, 36, 100), BRACE, (19, 12, -7, -2)),
        k(58, (9, 29, -8), (114, 7, 9, 52, -3, 75, 43, 100), BACK, (12, 27, -8, -4)),
        k(72, (3, 16, -4), (87, 8, 17, 85, -8, 76, 19, 100), FOLD, (9, 12)),
        k(88, (-3, 1), GUARD, FOLD), k(100, (), FOLD, GUARD)],
    "block": [
        k(0, (), FOLD, GUARD), k(20, (-9, 4, 2, 17), move(GUARD, z=33), move(GUARD, x=54, z=24), (10, 11, 15, 18)),
        k(38, (-13, -9, 3, 18), (69, 26, 10, 109, -9, 65, 4, 96), (56, 23, 13, 119, -8, 68, 3, 96), (13, 16, 22, 18)),
        k(71, (-7, -6, 0), move(GUARD, x=63, y=23), move(GUARD, x=51, y=26), (10, 12, 21, 14)),
        k(100, (-8, -7, 1), move(GUARD, x=66, y=24), move(GUARD, x=52, y=24, e=119), (12, 12, 18, 12))],
    "parry": [
        k(0, (), GUARD), k(19, (-6, -12, 5, 14), (48, 36, 21, 94, -12, 74, -15, 64), GUARD, (-4, 11, 11, 6)),
        k(34, (-9, 16, -4, 21), (77, -6, 20, 38, -19, 81, -32, 25), FOLD, (27, 21, -7, -1)),
        k(49, (-5, 25, -5, 11), (60, -26, 49, 36, -27, 81, -44, 18), move(FOLD, x=29), (14, 12, -8, -3)),
        k(72, (-2, 6, -2), move(FOLD, z=31, g=84), GUARD), k(100, (), GUARD)],
    "dodge": [
        k(0, (), GUARD, FOLD), k(17, (-10, 4, -5, 12, 4, 1), (39, 23, 16, 45, -9, 77, 3, 76), BACK, (12, 7, -9, 0)),
        k(34, (-13, 16, -12, 18, 12, 3), (51, 24, 19, 21, -13, 69, -7, 62), move(BACK, x=-36, e=88, z=39), (16, 8, -14, -3)),
        k(61, (-9, 11, -8, 8, 8, 2), move(FOLD, x=32, e=78), BRACE, (8, 7, -5, 0)),
        k(82, (-4, -6, 4, 6, 4, 2), FOLD, move(GUARD, x=32)), k(100, (), GUARD, FOLD)],
    "launch": [
        k(0, (), LOW, BRACE), k(15, (-8, 4, -3, 0, 4, 2), LOW, move(LOW, x=-19, e=40, z=46), (-7, 3, -4, 6)),
        k(34, (-5, 3, -4, 0, 7, 2), move(OPEN, z=63, g=9, w=-73), move(OPEN, x=-28, z=69, g=8, w=-68), (-13, 6, -10, 10)),
        k(55, (-2, -1, 2, 0, 2, 6), move(OPEN, x=-24, z=48, w=-77), move(OPEN, x=-27, z=41, w=-75)),
        k(80, (1, -2, 1), move(LOW, z=21, w=-76), move(LOW, z=24, w=-74)), k(100, (), LOW)],
    "slam": [
        k(0, (0,), GUARD, BACK),
        k(15, (-34, -12, -7), (59, 9, 20, 25, -6, 70, -4, 100), move(OPEN, x=-45)),
        k(24, (-48, -17, -10), (49, 8, 10, 5, -8, 79, -4, 100), move(OPEN, x=-67, e=38), (28, 12, -14, -4)),
        k(38, (-43, -15, -7), (42, 8, 12, 17, -8, 73, -4, 99), move(LOW, x=-55, e=48), (18, 7, -8, 0)),
        k(63, (-20, -7, -4), move(BRACE, x=23, e=45), LOW), k(100)],
    "hurt": [
        k(0), k(14, (17, -21, -10), LOW, move(OPEN, x=-56, z=49, e=57), (-6, 13, -17, -7)),
        k(32, (13, -13, -7), move(LOW, x=-11, z=37, e=16), OPEN),
        k(57, (-6, 1, 4), move(BRACE, x=2, e=62), LOW), k(100, (), FOLD, BRACE)],
    "lift": [
        k(0), k(21, (-29, 2), (57, 6, 9, 23, -9, 74, 0, 32), collar=(14, 2, 14, 2)),
        k(36, (-22, -1), (76, 4, 11, 53, -28, 47, 5, 26), collar=(18, 12, 16, 9)),
        k(58, (2, -3), (108, 8, 25, 62, -77, 16, 7, 13), collar=(7, 21, 4, 17)),
        k(84, (6, 1), move(HOLD, x=154, e=38), collar=(0, 17, 0, 17)),
        k(100, (3,), HOLD, collar=(0, 13, 0, 13))],
    "carry": [
        k(0, (3,), HOLD, collar=(0, 13, 0, 13)),
        k(38, (2, -1), move(HOLD, x=165, e=26), HOLD, (0, 9, 2, 11)),
        k(74, (4, 1), HOLD, move(HOLD, x=165, e=26), (2, 11, 0, 9)),
        k(100, (3,), HOLD, collar=(0, 13, 0, 13))],
    "throw": [
        k(0, (3,), HOLD, collar=(0, 13, 0, 13)),
        k(18, (7, -6, 2), move(HOLD, x=175, e=33), move(HOLD, x=172, e=38), (-3, 9, -5, 12)),
        k(33, (-7, -4), move(HOLD, x=139), move(HOLD, x=135), (13, 18, 13, 18)),
        k(46, (-17, 3), move(EMIT, x=101, z=14, y=1, e=11, t=7, r=3, w=-80), collar=(23, 11, 23, 11)),
        k(58, (-20, 5), (68, 1, 21, 8, -72, 13, 7, 7), collar=(12, 8, 9, 6)),
        k(75, (-11, 1), (31, 8, 35, 29, -46, 34, 3, 21)), k(100)],
    "airdrop": [
        k(0, (0,), HOLD),
        k(20, (5, -11, 4), move(HOLD, x=178, e=31), move(HOLD, x=173, e=31), (-6, 8, -6, 8)),
        k(34, (-6, -6, 2), move(HOLD, x=148, e=21), move(HOLD, x=145, e=21), (7, 16, 7, 16)),
        k(46, (-17, 4, -4), (100, 4, 9, 12, -68, -10, 10, 3), collar=(15, 11, 15, 11)),
        k(55, (-20, 6, -5), (86, 4, 8, 7, -61, -10, 10, 3)),
        k(72, (1, 18, -13), (-13, 4, 77, 34, -53, 36, 5, 11), (20, 4, 56, 14, -53, 36, 5, 11), (-12, 0, 11, 7)),
        k(91, (2, 9, -6), OPEN, move(OPEN, x=-5, z=37)), k(100, (), LOW)],
    # Offset loops. Anchor positions and nozzle steering remain live in game.
    "hover": [
        k(0, (), ZERO), k(21, (-1, -2, 1, 0, 4, -1), move(ZERO, x=-6, z=4, e=5), move(ZERO, x=3, z=-2), (-4, 2, 3, -2)),
        k(43, (.5, -.8, -1, 0, 2, 1), move(ZERO, x=-2, z=1, e=2), move(ZERO, x=4, z=4, e=-3), (1, -3, 2, 1)),
        k(66, (1, 2, -1, 0, -3, 5), move(ZERO, x=5, z=-3, e=-3), move(ZERO, x=-6, z=7, e=6), (4, -2, -4, 3)),
        k(87, (-.7, 1, .2, 0, 1, 2), move(ZERO, x=2, z=3), move(ZERO, x=-3, z=2, e=1), (1, 1, -3, 2)), k(100, (), ZERO)],
    "glide": [
        k(0, (), ZERO), k(24, (.6, -1, .6, 0, 2, -1), move(ZERO, x=-3, z=5, e=2), move(ZERO, x=1, z=-2), (-2, 1, 2, -1)),
        k(47, (-.3, .3, -.8, 0, 1, 0), move(ZERO, x=-2, z=2), move(ZERO, x=-1, z=1)),
        k(72, (-.7, 1, -.4, 0, -1, 2), move(ZERO, x=1, z=-2), move(ZERO, x=-3, z=5, e=2), (2, -1, -2, 1)), k(100, (), ZERO)],
}

def control_rig():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    data = bpy.data.armatures.new("Flight chassis")
    rig = bpy.data.objects.new("AEGIS motion", data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    rig.rotation_euler.x = pi / 2
    rig.show_in_front = True
    rig.animation_data_create()
    bpy.ops.object.mode_set(mode='EDIT')

    def joint(name, loc, length, parent=None):
        bone = data.edit_bones.new(name)
        bone.head = loc
        bone.tail = Vector(loc) + Vector((0, length, 0))
        bone.parent = parent
        bone.roll = 0
        return bone

    pelvis = joint('pelvis', (0, 1.035, 0), .085)
    spine = joint('thorax', pelvis.tail, .53, pelvis)
    joint('visor', (0, 1.732, -.01), .236, spine)
    for sign, suffix in ((1, '.R'), (-1, '.L')):
        arm = joint('arm'+suffix, (.221*sign, 1.578, 0), -.325, spine)
        elbow = joint('elbow'+suffix, arm.tail, -.287, arm)
        wrist = joint('wrist'+suffix, elbow.tail, -.105, elbow)
        joint('grip'+suffix, wrist.tail, -.08, wrist)
        thigh = joint('thigh'+suffix, (.093*sign, 1.035, 0), -.451, pelvis)
        knee = joint('knee'+suffix, thigh.tail, -.445, thigh)
        joint('sole'+suffix, knee.tail, -.14, knee)
    bpy.ops.object.mode_set(mode='OBJECT')
    for b in rig.pose.bones:
        b.rotation_mode = 'ZXY' if b.name.startswith(('arm', 'thorax')) else 'ZYX'
    return rig

def channels(rig):
    # Angles in degrees, translations in mm. Reconcile the -Y bone rest
    # orientation with Three's unrotated parent axes. The rig uses only
    # axis-aligned rest frames, so this is a diagonal rotation.
    def ch(name, axis, factor=radians(1), prop='rotation_euler'):
        basis = rig.data.bones[name].matrix_local.to_3x3()
        assert abs(basis[axis][axis]) > .9999
        return (name, prop, axis, factor * round(basis[axis][axis]))

    mapping = [ch('thorax', axis) for axis in range(3)]
    mapping += [ch('pelvis', 1, -.001, 'location'), ch('thigh.R', 0), ch('thigh.L', 0)]
    for sign, suffix in ((1, '.R'), (-1, '.L')):
        for name in ('arm', 'elbow', 'wrist'):
            mapping.extend(ch(name+suffix, axis, radians(1 if axis == 0 else sign))
                           for axis in range(1 if name == 'elbow' else 3))
        mapping.extend([ch('grip'+suffix, 0, radians(1.35)), ch('arm'+suffix, 2, -.001, 'location'),
                        ch('arm'+suffix, 1, .001, 'location')])
    return mapping

def author():
    rig = control_rig()
    mapping = channels(rig)
    for name, keys in clips.items():
        assert keys[0][0] == 0 and keys[-1][0] == 100
        assert all(a[0] < b[0] for a, b in zip(keys, keys[1:]))
        action = bpy.data.actions.new('AEGIS.'+name)
        action.use_fake_user = True
        rig.animation_data.action = action
        for frame, body, right, left, collar in keys:
            row = (*body, *right, *collar[:2], *left, *collar[2:])
            for (bone, prop, axis, factor), value in zip(mapping, row, strict=True):
                pb = rig.pose.bones[bone]
                getattr(pb, prop)[axis] = value * factor
                pb.keyframe_insert(data_path=prop, index=axis, frame=frame, group=bone)
            # Preview only. The live solver controls gaze and lower legs.
            for bone, amount in (('visor', -.73*body[0]), ('knee.R', -1.32*body[4]), ('knee.L', -1.32*body[5])):
                ctrl = rig.pose.bones[bone]
                ctrl.rotation_euler.x = amount * ch_factor(rig, bone)
                ctrl.keyframe_insert(data_path='rotation_euler', index=0, frame=frame, group=bone)
        for curve in action.fcurves:
            for point in curve.keyframe_points:
                point.interpolation = 'BEZIER'
                point.handle_left_type = point.handle_right_type = 'AUTO_CLAMPED'
            curve.update()
    rig.animation_data.action = bpy.data.actions["AEGIS.cross"]
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 0, 100
    scene.frame_set(48)
    SOURCE.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE), compress=True)

def ch_factor(rig, bone):
    return radians(round(rig.data.bones[bone].matrix_local[0][0]))

def pack(values):
    # Small signed deltas between frames take one byte. Absolute samples
    # have a precision of 0.1 degree / mm / percent.
    last = [0] * len(values[0])
    data = bytearray()
    for row in values:
        for i, sample in enumerate(row):
            value = round(sample*10)
            delta = value - last[i]
            last[i] = value
            n = delta*2 if delta >= 0 else -2*delta-1
            while n >= 128:
                data.append(128 | (n & 127))
                n >>= 7
            data.append(n)
    return base64.b64encode(data).decode('ascii')

def bake():
    rig = bpy.data.objects['AEGIS motion']
    mapping = channels(rig)
    lines = ["// Blender Actions baked by motion32.py. Run the exporter to update.", "export const motionData = {"]
    count = 0
    for name in clips:
        action = bpy.data.actions['AEGIS.'+name]
        tracks = [(action.fcurves.find(rig.pose.bones[b].path_from_id(prop), index=axis), scale)
                  for b, prop, axis, scale in mapping]
        steps = {'salvo': 75, 'sweep': 60, 'cycle': 12, 'carry': 16, 'pulse': 25,
                 'orb': 25, 'hover': 24, 'glide': 24, 'airdrop': 50, 'chest': 50}.get(name, 32)
        frames = [[curve.evaluate(100*i/steps) / scale for curve, scale in tracks] for i in range(steps+1)]
        assert all(abs(n) < 225 for row in frames for n in row)
        count += len(frames)
        lines.append(f"  {name}: [{steps},'{pack(frames)}'],")
    lines.append("}")
    (HERE.parent/'generated/motion32-clips.js').write_text('\n'.join(lines)+'\n', encoding='utf-8')
    print(f'AEGIS motion: {len(clips)} Actions, {count} frames, {len(mapping)} tracks, source {SOURCE}')

if __name__ == '__main__':
    if "--rebake" not in sys.argv:
        author()
    bake()
