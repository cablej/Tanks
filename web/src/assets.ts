import play from '../../Tanks/Images.xcassets/PlayIcon.imageset/PlayIcon.png';
import upgrade from '../../Tanks/Images.xcassets/UpgradeIcon.imageset/UpgradeIcon.png';
import tutorial from '../../Tanks/Images.xcassets/QuestionMarkIcon.imageset/QuestionMarkIcon.png';
import pause from '../../Tanks/Images.xcassets/pause.imageset/1399344220_controls_pause.png';
import resume from '../../Tanks/Images.xcassets/play.imageset/controls_play_32.png';
import exit from '../../Tanks/Images.xcassets/exit.imageset/exit.png';
import gameCenter from '../../Tanks/Images.xcassets/GameCenterIcon.imageset/GameCenterIcon.png';
import back from '../../Tanks/Images.xcassets/BackIcon.imageset/BackIcon.png';
import add from '../../Tanks/Images.xcassets/AddButton.imageset/AddButton.png';
import filled from '../../Tanks/Images.xcassets/RoundWhiteCircle.imageset/RoundWhiteCircle.png';
import empty from '../../Tanks/Images.xcassets/RoundWhiteCircleBorder.imageset/RoundWhiteCircleBorder.png';
import check from '../../Tanks/Images.xcassets/check.imageset/check.png';
import first from '../../Tanks/Images.xcassets/level1.imageset/level1.png';
import second from '../../Tanks/Images.xcassets/level2.imageset/level2.png';
import shell from '../../Tanks/Images.xcassets/bullet.imageset/Image.png';
import lesson1 from '../../Tanks/Images.xcassets/tutorial1.imageset/tutorial1 copy.png';
import lesson2 from '../../Tanks/Images.xcassets/tutorial2.imageset/tutorial2.png';
import lesson3 from '../../Tanks/Images.xcassets/tutorial3.imageset/tutorial3.png';
import lesson4 from '../../Tanks/Images.xcassets/tutorial4.imageset/tutorial4.png';
import lesson5 from '../../Tanks/Images.xcassets/tutorial5.imageset/tutorial4.png';

function image(src: string): HTMLImageElement {
  const element = new Image();
  element.src = src;
  return element;
}

export const art = {
  play: image(play), upgrade: image(upgrade), tutorial: image(tutorial), pause: image(pause),
  resume: image(resume), exit: image(exit), gameCenter: image(gameCenter), back: image(back),
  add: image(add), filled: image(filled), empty: image(empty), check: image(check), shell: image(shell),
  previews: [first, second].map(image), lessons: [lesson1, lesson2, lesson3, lesson4, lesson5].map(image),
};
