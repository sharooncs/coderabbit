// The walk: seven stretches, each running from one stop to the next.
// frames: how long the film of the stretch is, at 24 frames a second.
// sketch: the size in bytes of its light version, so that loading can be shown as real progress.
// curve: how far through the film to be at 0, 1/16, 2/16 ... 16/16 of the way. It is worked out from how much the picture
//        changes from frame to frame, so that the walk keeps an even pace and only slows a little at the stops.
export const FPS = 24;
export const SHOTS = {
  wide: [
    { frames: 265, sketch: 2092412, curve: [0, .064, .126, .18, .232, .282, .334, .418, .593, .662, .713, .762, .804, .847, .889, .934, 1] },
    { frames: 145, sketch: 1197052, curve: [0, .108, .196, .267, .322, .367, .406, .441, .476, .512, .55, .592, .639, .695, .771, .885, 1] },
    { frames: 145, sketch: 1111710, curve: [0, .081, .15, .21, .26, .301, .339, .376, .415, .455, .496, .544, .609, .692, .783, .886, 1] },
    { frames: 145, sketch: 916594, curve: [0, .115, .21, .282, .339, .391, .436, .473, .509, .548, .592, .636, .677, .729, .795, .884, 1] },
    { frames: 121, sketch: 822200, curve: [0, .113, .203, .281, .34, .39, .435, .476, .514, .555, .597, .641, .685, .737, .802, .891, 1] },
    { frames: 169, sketch: 852122, curve: [0, .081, .163, .236, .286, .323, .356, .39, .428, .478, .519, .573, .638, .687, .761, .886, 1] },
    { frames: 169, sketch: 774616, curve: [0, .083, .146, .223, .306, .353, .393, .452, .508, .556, .603, .651, .701, .757, .821, .894, 1] },
  ],
  tall: [
    { frames: 289, sketch: 1846034, curve: [0, .066, .119, .168, .226, .286, .347, .41, .513, .648, .7, .74, .78, .822, .869, .923, 1] },
    { frames: 145, sketch: 1040674, curve: [0, .087, .16, .227, .285, .337, .386, .432, .48, .527, .576, .628, .682, .74, .809, .902, 1] },
    { frames: 145, sketch: 860182, curve: [0, .067, .126, .182, .235, .284, .329, .377, .427, .478, .528, .583, .643, .718, .801, .898, 1] },
    { frames: 145, sketch: 816534, curve: [0, .119, .192, .254, .304, .343, .376, .409, .44, .469, .499, .533, .58, .64, .742, .873, 1] },
    { frames: 121, sketch: 754254, curve: [0, .1, .18, .252, .32, .372, .422, .469, .514, .555, .597, .639, .684, .737, .806, .895, 1] },
    { frames: 169, sketch: 1030184, curve: [0, .085, .149, .203, .255, .3, .339, .382, .438, .507, .573, .625, .669, .732, .818, .911, 1] },
    { frames: 169, sketch: 1270440, curve: [0, .105, .194, .281, .354, .4, .452, .505, .546, .585, .625, .665, .706, .752, .81, .888, 1] },
  ],
};

// How much scroll each stretch takes, in strides. The first is the long walk in from the mall.
export const STRIDE = [1.7, 1, 1, 1, 0.9, 1.1, 1.25];

// The last picture, from above: where the shop stands in it (left, top, right, bottom, from 0 to 1), the colour of the
// plain surface round it, and where the name of each room goes.
export const SHOP = { wide: [0.498, 0.074, 0.862, 0.908], tall: [0.122, 0.149, 0.878, 0.696] };
export const GROUND = { wide: '#f5ecda', tall: '#f5ecda' };
export const SPOTS = {
  wide: [[0.665, 0.834], [0.6, 0.525], [0.693, 0.426], [0.8, 0.566], [0.79, 0.356], [0.674, 0.25], [0.545, 0.24]],
  tall: [[0.47, 0.64], [0.339, 0.443], [0.526, 0.38], [0.74, 0.469], [0.72, 0.335], [0.488, 0.27], [0.215, 0.26]],
};

// The way the walk goes over the small map, in percent of its width and height: eight steps to a stretch.
export const PATH = [
  [48, 98], [47, 98], [47, 98], [46, 98], [42, 88], [45, 77], [49, 69], [45, 63],
  [41, 59], [39, 58], [36, 56], [34, 53], [33, 49], [33, 46], [33, 43], [33, 41],
  [34, 40], [36, 41], [40, 42], [43, 45], [46, 50], [47, 54], [47, 58], [47, 61],
  [48, 62], [52, 64], [58, 64], [64, 62], [68, 57], [65, 51], [63, 46], [62, 43],
  [61, 40], [61, 39], [62, 37], [62, 36], [62, 34], [62, 32], [62, 30], [61, 29],
  [59, 28], [56, 27], [49, 27], [42, 26], [34, 27], [26, 31], [20, 33], [16, 33],
  [13, 32],
];
