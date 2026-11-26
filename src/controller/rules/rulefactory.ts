import { NineBall } from "./nineball"
import { EightBall } from "./eightball"
import { Rules } from "./rules"
import { Snooker } from "./snooker"
import { ThreeCushion } from "./threecushion"
import { Drill } from "./drill"
import { Sagu } from "./sagu"
import { Reveal } from "./reveal"
import { Libre } from "./libre"
import { WhiteColour } from "./whitecolour"

export class RuleFactory {
  static create(ruletype, container): Rules {
    switch (ruletype) {
      case "threecushion":
        return new ThreeCushion(container)
      case "sagu":
        return new Sagu(container)
      case "libre":
        return new Libre(container)
      case "threecushion-drill":
        return new Drill(container)
      case "eightball":
        return new EightBall(container)
      case "reveal":
        return new Reveal(container)
      case "snooker":
        return new Snooker(container)
      // White Colour fork: solo break with the declared white.
      case "whitecolour":
        return new WhiteColour(container)
      default:
        return new NineBall(container)
    }
  }
}
