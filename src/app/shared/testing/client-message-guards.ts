// For specs only: the app must never import this file. It sends these messages and never gets one.
import { isBoolean, isSeat, isTileId } from "../api/message-guards";
import type {
	AddBotMessage,
	ArrangeMessage,
	DrawMessage,
	HelloMessage,
	LeaveMessage,
	PingMessage,
	PlayMessage,
	ReadyMessage,
	RematchMessage,
	RemoveBotMessage,
	StartMessage,
} from "../api/protocol";
import { isString, listOf, oneOf, shape } from "../api/protocol-guards";

/** Checks a `hello` message. */
export const isHelloMessage = shape<HelloMessage>({ type: oneOf("hello"), token: isString });

/** Checks a `ready` message. */
export const isReadyMessage = shape<ReadyMessage>({ type: oneOf("ready"), ready: isBoolean });

/** Checks an `add_bot` message. */
export const isAddBotMessage = shape<AddBotMessage>({ type: oneOf("add_bot") });

/** Checks a `remove_bot` message. */
export const isRemoveBotMessage = shape<RemoveBotMessage>({
	type: oneOf("remove_bot"),
	seat: isSeat,
});

/** Checks a `start` message. */
export const isStartMessage = shape<StartMessage>({ type: oneOf("start") });

/** Checks a `play` message. It has no limits: the server says what is wrong with a turn. */
export const isPlayMessage = shape<PlayMessage>({
	type: oneOf("play"),
	table: listOf(listOf(isTileId)),
});

/** Checks a `draw` message. */
export const isDrawMessage = shape<DrawMessage>({ type: oneOf("draw") });

/** Checks an `arrange` message. Like `play`, it has no limits. */
export const isArrangeMessage = shape<ArrangeMessage>({
	type: oneOf("arrange"),
	table: listOf(listOf(isTileId)),
});

/** Checks a `rematch` message. */
export const isRematchMessage = shape<RematchMessage>({ type: oneOf("rematch") });

/** Checks a `leave` message. */
export const isLeaveMessage = shape<LeaveMessage>({ type: oneOf("leave") });

/** Checks a `ping` message. */
export const isPingMessage = shape<PingMessage>({ type: oneOf("ping") });
