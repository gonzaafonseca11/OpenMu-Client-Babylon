// Mu Bardo: OpenMU's small wings (12/130-135) draw a bigger wing's model in fewer squares, so the
// original's scale for that wing would cut them; each gets the scale that fits its squares.
export const SMALL_WING_ICON_SCALE: Readonly<Record<string, number>> = {
  '12_130': 0.0013, // Cape of Lord's model, 2 x 3 into 2 x 2
  '12_131': 0.0015, // Wing of Curse's, 4 x 2 into 3 x 2
  '12_132': 0.002, // Wings of Elf's, already 3 x 2
  '12_133': 0.0012, // Wings of Heaven's, 5 x 3 into 3 x 2
  '12_134': 0.0012, // Wings of Satan's, 5 x 2 into 3 x 2
  '12_135': 0.0017, // Cape of Fighter's, 2 x 3 into 2 x 2
};
