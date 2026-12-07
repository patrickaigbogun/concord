export interface EmojiEntry {
	shortcode: string
	emoji: string
	keywords: string[]
}

/**
 * Curated expressive emoji catalog for Concord's `:query` / `:/query` autosuggest bar.
 * Rendered via Google Noto Animated WebP (when animated) + Google Noto Color PNG (Apache 2.0),
 * with automatic offline fallback to system native emojis.
 */
export const EMOJI_CATALOG: EmojiEntry[] = [
	// Water, Nature & Weather
	{ shortcode: 'water', emoji: '💧', keywords: ['droplet', 'drop', 'sweat', 'tear', 'liquid', 'hydrate'] },
	{ shortcode: 'wave', emoji: '🌊', keywords: ['water', 'ocean', 'sea', 'surf', 'tsunami'] },
	{ shortcode: 'sweat_drops', emoji: '💦', keywords: ['water', 'splash', 'wet', 'droplets'] },
	{ shortcode: 'rain', emoji: '🌧️', keywords: ['water', 'cloud', 'weather', 'storm'] },
	{ shortcode: 'umbrella', emoji: '☔', keywords: ['water', 'rain', 'weather'] },
	{ shortcode: 'fire', emoji: '🔥', keywords: ['flame', 'lit', 'hot', 'burn', 'trending'] },
	{ shortcode: 'sparkles', emoji: '✨', keywords: ['stars', 'shine', 'magic', 'clean', 'glitter'] },
	{ shortcode: 'zap', emoji: '⚡', keywords: ['lightning', 'bolt', 'fast', 'electric', 'energy'] },
	{ shortcode: 'star', emoji: '⭐', keywords: ['favorite', 'gold', 'night'] },
	{ shortcode: 'glowing_star', emoji: '🌟', keywords: ['star', 'bright', 'sparkle'] },
	{ shortcode: 'sun', emoji: '☀️', keywords: ['sunny', 'bright', 'morning', 'day'] },
	{ shortcode: 'moon', emoji: '🌙', keywords: ['night', 'crescent', 'sleep'] },
	{ shortcode: 'full_moon', emoji: '🌕', keywords: ['night', 'lunar'] },
	{ shortcode: 'rainbow', emoji: '🌈', keywords: ['colors', 'sky', 'pride'] },
	{ shortcode: 'snowflake', emoji: '❄️', keywords: ['cold', 'winter', 'ice', 'chill'] },
	{ shortcode: 'cloud', emoji: '☁️', keywords: ['sky', 'weather'] },
	{ shortcode: 'tornado', emoji: '🌪️', keywords: ['storm', 'wind', 'chaos'] },
	{ shortcode: 'earth', emoji: '🌍', keywords: ['world', 'globe', 'planet'] },
	{ shortcode: 'seedling', emoji: '🌱', keywords: ['plant', 'grow', 'green', 'leaf', 'sprout'] },
	{ shortcode: 'herb', emoji: '🌿', keywords: ['leaf', 'green', 'plant', 'nature'] },
	{ shortcode: 'four_leaf_clover', emoji: '🍀', keywords: ['luck', 'lucky', 'green'] },
	{ shortcode: 'rose', emoji: '🌹', keywords: ['flower', 'love', 'red'] },
	{ shortcode: 'cherry_blossom', emoji: '🌸', keywords: ['flower', 'spring', 'pink'] },
	{ shortcode: 'hibiscus', emoji: '🌺', keywords: ['flower', 'tropical'] },
	{ shortcode: 'sunflower', emoji: '🌻', keywords: ['flower', 'yellow', 'sun'] },
	{ shortcode: 'cactus', emoji: '🌵', keywords: ['desert', 'plant'] },
	{ shortcode: 'palm_tree', emoji: '🌴', keywords: ['beach', 'vacation', 'tropical'] },

	// Faces & Emotions
	{ shortcode: 'smile', emoji: '😊', keywords: ['happy', 'blush', 'warm', 'glad'] },
	{ shortcode: 'grin', emoji: '😁', keywords: ['happy', 'cheese', 'teeth'] },
	{ shortcode: 'joy', emoji: '😂', keywords: ['laugh', 'lol', 'lmao', 'haha', 'tears', 'funny'] },
	{ shortcode: 'rofl', emoji: '🤣', keywords: ['laugh', 'lmao', 'lol', 'hilarious', 'rolling'] },
	{ shortcode: 'sob', emoji: '😭', keywords: ['cry', 'crying', 'sad', 'tears', 'bawling', 'water'] },
	{ shortcode: 'cry', emoji: '😢', keywords: ['sad', 'tear'] },
	{ shortcode: 'holding_back_tears', emoji: '🥹', keywords: ['pleading', 'touched', 'aww', 'emotional'] },
	{ shortcode: 'pleading', emoji: '🥺', keywords: ['puppy', 'please', 'cute', 'aww'] },
	{ shortcode: 'heart_eyes', emoji: '😍', keywords: ['love', 'crush', 'adore'] },
	{ shortcode: 'smiling_hearts', emoji: '🥰', keywords: ['love', 'adore', 'warm', 'crush'] },
	{ shortcode: 'kiss', emoji: '😘', keywords: ['love', 'mwah', 'flirt'] },
	{ shortcode: 'wink', emoji: '😉', keywords: ['flirt', 'joke', 'sly'] },
	{ shortcode: 'smirk', emoji: '😏', keywords: ['sly', 'smug', 'flirt'] },
	{ shortcode: 'sunglasses', emoji: '😎', keywords: ['cool', 'chill', 'smooth', 'boss'] },
	{ shortcode: 'star_struck', emoji: '🤩', keywords: ['wow', 'amazed', 'excited'] },
	{ shortcode: 'party_face', emoji: '🥳', keywords: ['celebrate', 'birthday', 'woohoo'] },
	{ shortcode: 'thinking', emoji: '🤔', keywords: ['hmm', 'wonder', 'curious', 'ponder'] },
	{ shortcode: 'raised_eyebrow', emoji: '🤨', keywords: ['sus', 'suspicious', 'doubt', 'hmm'] },
	{ shortcode: 'neutral', emoji: '😐', keywords: ['meh', 'deadpan', 'blank'] },
	{ shortcode: 'expressionless', emoji: '😑', keywords: ['bruh', 'blank', 'done'] },
	{ shortcode: 'rolling_eyes', emoji: '🙄', keywords: ['whatever', 'annoyed', 'sigh'] },
	{ shortcode: 'grimacing', emoji: '😬', keywords: ['awkward', 'yikes', 'oof', 'cringe'] },
	{ shortcode: 'relieved', emoji: '😌', keywords: ['calm', 'peace', 'zen'] },
	{ shortcode: 'pensive', emoji: '😔', keywords: ['sad', 'down', 'sorry'] },
	{ shortcode: 'sleepy', emoji: '😴', keywords: ['tired', 'zzz', 'nap', 'bed'] },
	{ shortcode: 'drool', emoji: '🤤', keywords: ['hungry', 'yum', 'tasty'] },
	{ shortcode: 'sweat_smile', emoji: '😅', keywords: ['nervous', 'phew', 'relief', 'awkward'] },
	{ shortcode: 'melting', emoji: '🫠', keywords: ['melt', 'hot', 'embarrassed', 'done'] },
	{ shortcode: 'salute', emoji: '🫡', keywords: ['respect', 'yes', 'sir', 'aye'] },
	{ shortcode: 'shushing', emoji: '🤫', keywords: ['quiet', 'secret', 'shh'] },
	{ shortcode: 'mind_blown', emoji: '🤯', keywords: ['woah', 'boom', 'shocked', 'crazy'] },
	{ shortcode: 'flushed', emoji: '😳', keywords: ['shocked', 'embarrassed', 'blush', 'woah'] },
	{ shortcode: 'scream', emoji: '😱', keywords: ['omg', 'scared', 'shock', 'horror'] },
	{ shortcode: 'hot', emoji: '🥵', keywords: ['sweat', 'heat', 'spicy'] },
	{ shortcode: 'cold', emoji: '🥶', keywords: ['freeze', 'icy', 'brrr'] },
	{ shortcode: 'angry', emoji: '😠', keywords: ['mad', 'annoyed'] },
	{ shortcode: 'rage', emoji: '🤬', keywords: ['mad', 'furious', 'cursing', 'swear'] },
	{ shortcode: 'triumph', emoji: '😤', keywords: ['huff', 'proud', 'frustrated'] },
	{ shortcode: 'skull', emoji: '💀', keywords: ['dead', 'ded', 'lmao', 'rip', 'dying'] },
	{ shortcode: 'clown', emoji: '🤡', keywords: ['joke', 'fool', 'silly'] },
	{ shortcode: 'ghost', emoji: '👻', keywords: ['boo', 'spooky', 'halloween'] },
	{ shortcode: 'alien', emoji: '👽', keywords: ['space', 'ufo', 'weird'] },
	{ shortcode: 'robot', emoji: '🤖', keywords: ['bot', 'ai', 'tech'] },
	{ shortcode: 'devil', emoji: '😈', keywords: ['evil', 'mischief', 'imp'] },
	{ shortcode: 'halo', emoji: '😇', keywords: ['angel', 'innocent', 'blessed'] },
	{ shortcode: 'nerd', emoji: '🤓', keywords: ['glasses', 'smart', 'geek', 'actually'] },
	{ shortcode: 'monocle', emoji: '🧐', keywords: ['inspect', 'hmm', 'detective'] },
	{ shortcode: 'zany', emoji: '🤪', keywords: ['crazy', 'goofy', 'wild'] },
	{ shortcode: 'woozy', emoji: '🥴', keywords: ['dizzy', 'drunk', 'weird'] },
	{ shortcode: 'upside_down', emoji: '🙃', keywords: ['sarcasm', 'fine', 'smile'] },
	{ shortcode: 'peeking', emoji: '🫣', keywords: ['peek', 'shy', 'nervous'] },
	{ shortcode: 'yawn', emoji: '🥱', keywords: ['bored', 'tired', 'sleepy'] },
	{ shortcode: 'nauseated', emoji: '🤢', keywords: ['sick', 'gross', 'ew'] },
	{ shortcode: 'vomit', emoji: '🤮', keywords: ['sick', 'gross', 'puke'] },
	{ shortcode: 'sneeze', emoji: '🤧', keywords: ['sick', 'cold', 'achoo'] },
	{ shortcode: 'hug', emoji: '🤗', keywords: ['warm', 'cuddle', 'care'] },
	{ shortcode: 'shrug', emoji: '🤷', keywords: ['idk', 'dunno', 'whatever'] },
	{ shortcode: 'facepalm', emoji: '🤦', keywords: ['smh', 'bruh', 'oops'] },

	// Gestures & Hands
	{ shortcode: 'thumbsup', emoji: '👍', keywords: ['yes', 'ok', 'good', 'like', '+1', 'nice'] },
	{ shortcode: 'thumbsdown', emoji: '👎', keywords: ['no', 'bad', 'dislike', '-1'] },
	{ shortcode: 'clap', emoji: '👏', keywords: ['bravo', 'applause', 'congrats'] },
	{ shortcode: 'pray', emoji: '🙏', keywords: ['please', 'thanks', 'thankyou', 'amen', 'hope'] },
	{ shortcode: 'raised_hands', emoji: '🙌', keywords: ['hooray', 'yay', 'celebrate', 'praise'] },
	{ shortcode: 'handshake', emoji: '🤝', keywords: ['deal', 'agree', 'partner'] },
	{ shortcode: 'wave_hand', emoji: '👋', keywords: ['hi', 'hello', 'hey', 'bye'] },
	{ shortcode: 'ok_hand', emoji: '👌', keywords: ['perfect', 'nice', 'chef'] },
	{ shortcode: 'pinched_fingers', emoji: '🤌', keywords: ['italian', 'chefskiss', 'perfect'] },
	{ shortcode: 'peace', emoji: '✌️', keywords: ['victory', 'chill', 'two'] },
	{ shortcode: 'crossed_fingers', emoji: '🤞', keywords: ['luck', 'hope', 'fingers'] },
	{ shortcode: 'muscle', emoji: '💪', keywords: ['strong', 'flex', 'gym', 'power'] },
	{ shortcode: 'point_right', emoji: '👉', keywords: ['look', 'there', 'this'] },
	{ shortcode: 'point_left', emoji: '👈', keywords: ['back', 'shy'] },
	{ shortcode: 'point_up', emoji: '☝️', keywords: ['idea', 'actually', 'one'] },
	{ shortcode: 'middle_finger', emoji: '🖕', keywords: ['fu', 'rude'] },
	{ shortcode: 'heart_hands', emoji: '🫶', keywords: ['love', 'appreciate', 'care'] },
	{ shortcode: 'eyes', emoji: '👀', keywords: ['look', 'watch', 'see', 'curious', 'tea'] },
	{ shortcode: 'brain', emoji: '🧠', keywords: ['smart', 'think', 'mind', 'iq'] },

	// Hearts & Symbols
	{ shortcode: 'heart', emoji: '❤️', keywords: ['love', 'red', 'like'] },
	{ shortcode: 'green_heart', emoji: '💚', keywords: ['love', 'green', 'concord'] },
	{ shortcode: 'brown_heart', emoji: '🤎', keywords: ['love', 'brown', 'warm'] },
	{ shortcode: 'black_heart', emoji: '🖤', keywords: ['love', 'dark', 'goth'] },
	{ shortcode: 'white_heart', emoji: '🤍', keywords: ['love', 'pure', 'clean'] },
	{ shortcode: 'fire_heart', emoji: '❤️‍🔥', keywords: ['passion', 'love', 'lit'] },
	{ shortcode: 'broken_heart', emoji: '💔', keywords: ['sad', 'hurt', 'heartbreak'] },
	{ shortcode: 'two_hearts', emoji: '💕', keywords: ['love', 'cute'] },
	{ shortcode: '100', emoji: '💯', keywords: ['hundred', 'facts', 'real', 'true', 'perfect'] },
	{ shortcode: 'check', emoji: '✅', keywords: ['done', 'yes', 'verified', 'ok'] },
	{ shortcode: 'cross', emoji: '❌', keywords: ['no', 'wrong', 'cancel', 'x'] },
	{ shortcode: 'warning', emoji: '⚠️', keywords: ['alert', 'caution', 'danger'] },
	{ shortcode: 'question', emoji: '❓', keywords: ['what', 'huh', 'ask'] },
	{ shortcode: 'exclamation', emoji: '❗', keywords: ['important', 'alert', 'bang'] },
	{ shortcode: 'boom', emoji: '💥', keywords: ['explosion', 'pow', 'bang', 'impact'] },
	{ shortcode: 'zzz', emoji: '💤', keywords: ['sleep', 'tired', 'bored'] },
	{ shortcode: 'speech', emoji: '💬', keywords: ['chat', 'talk', 'message'] },
	{ shortcode: 'thought', emoji: '💭', keywords: ['think', 'dream', 'idea'] },
	{ shortcode: 'infinity', emoji: '♾️', keywords: ['forever', 'loop'] },

	// Animals
	{ shortcode: 'bat', emoji: '🦇', keywords: ['batcave', 'batman', 'gotham', 'night', 'vampire'] },
	{ shortcode: 'cat', emoji: '🐱', keywords: ['kitty', 'meow', 'pet'] },
	{ shortcode: 'dog', emoji: '🐶', keywords: ['puppy', 'woof', 'pet'] },
	{ shortcode: 'fox', emoji: '🦊', keywords: ['clever', 'orange'] },
	{ shortcode: 'wolf', emoji: '🐺', keywords: ['pack', 'howl', 'wild'] },
	{ shortcode: 'lion', emoji: '🦁', keywords: ['king', 'roar', 'brave'] },
	{ shortcode: 'bear', emoji: '🐻', keywords: ['grizzly', 'cute'] },
	{ shortcode: 'panda', emoji: '🐼', keywords: ['cute', 'bamboo'] },
	{ shortcode: 'monkey', emoji: '🐒', keywords: ['ape', 'banana'] },
	{ shortcode: 'see_no_evil', emoji: '🙈', keywords: ['shy', 'oops', 'monkey', 'hide'] },
	{ shortcode: 'goat', emoji: '🐐', keywords: ['greatest', 'legend', 'king'] },
	{ shortcode: 'snake', emoji: '🐍', keywords: ['python', 'sly'] },
	{ shortcode: 'dragon', emoji: '🐉', keywords: ['fire', 'myth', 'epic'] },
	{ shortcode: 'butterfly', emoji: '🦋', keywords: ['pretty', 'fly', 'nature'] },
	{ shortcode: 'bee', emoji: '🐝', keywords: ['honey', 'buzz'] },
	{ shortcode: 'turtle', emoji: '🐢', keywords: ['slow', 'chill'] },
	{ shortcode: 'octopus', emoji: '🐙', keywords: ['sea', 'ocean', 'water'] },
	{ shortcode: 'whale', emoji: '🐳', keywords: ['ocean', 'water', 'sea', 'big'] },
	{ shortcode: 'dolphin', emoji: '🐬', keywords: ['ocean', 'water', 'sea'] },
	{ shortcode: 'shark', emoji: '🦈', keywords: ['ocean', 'water', 'jaws'] },
	{ shortcode: 'eagle', emoji: '🦅', keywords: ['bird', 'fly', 'freedom'] },
	{ shortcode: 'owl', emoji: '🦉', keywords: ['night', 'wise', 'bird'] },
	{ shortcode: 'penguin', emoji: '🐧', keywords: ['linux', 'cold', 'bird'] },

	// Food & Drink
	{ shortcode: 'coffee', emoji: '☕', keywords: ['espresso', 'tea', 'morning', 'cafe', 'drink'] },
	{ shortcode: 'tea', emoji: '🍵', keywords: ['matcha', 'green', 'drink', 'gossip'] },
	{ shortcode: 'water_glass', emoji: '🥛', keywords: ['milk', 'drink', 'hydrate'] },
	{ shortcode: 'beer', emoji: '🍺', keywords: ['cheers', 'drink', 'pub'] },
	{ shortcode: 'wine', emoji: '🍷', keywords: ['drink', 'classy', 'red'] },
	{ shortcode: 'champagne', emoji: '🍾', keywords: ['celebrate', 'party', 'pop'] },
	{ shortcode: 'pizza', emoji: '🍕', keywords: ['food', 'slice', 'cheese'] },
	{ shortcode: 'burger', emoji: '🍔', keywords: ['food', 'fastfood'] },
	{ shortcode: 'fries', emoji: '🍟', keywords: ['food', 'snack'] },
	{ shortcode: 'taco', emoji: '🌮', keywords: ['food', 'mexican'] },
	{ shortcode: 'ramen', emoji: '🍜', keywords: ['noodles', 'soup', 'food'] },
	{ shortcode: 'sushi', emoji: '🍣', keywords: ['food', 'japanese'] },
	{ shortcode: 'cake', emoji: '🎂', keywords: ['birthday', 'sweet', 'dessert'] },
	{ shortcode: 'cookie', emoji: '🍪', keywords: ['sweet', 'snack'] },
	{ shortcode: 'watermelon', emoji: '🍉', keywords: ['water', 'fruit', 'summer'] },
	{ shortcode: 'peach', emoji: '🍑', keywords: ['fruit'] },
	{ shortcode: 'cherries', emoji: '🍒', keywords: ['fruit', 'sweet'] },
	{ shortcode: 'strawberry', emoji: '🍓', keywords: ['fruit', 'berry'] },
	{ shortcode: 'avocado', emoji: '🥑', keywords: ['green', 'guac', 'food'] },
	{ shortcode: 'popcorn', emoji: '🍿', keywords: ['movie', 'drama', 'watch'] },
	{ shortcode: 'cooking', emoji: '🍳', keywords: ['cook', 'let him cook', 'breakfast', 'egg'] },
	{ shortcode: 'salt', emoji: '🧂', keywords: ['salty', 'seasoning'] },

	// Objects, Activities & Celebration
	{ shortcode: 'tada', emoji: '🎉', keywords: ['party', 'congrats', 'celebrate', 'confetti'] },
	{ shortcode: 'confetti', emoji: '🎊', keywords: ['party', 'celebrate'] },
	{ shortcode: 'balloon', emoji: '🎈', keywords: ['party', 'birthday'] },
	{ shortcode: 'gift', emoji: '🎁', keywords: ['present', 'birthday', 'surprise'] },
	{ shortcode: 'trophy', emoji: '🏆', keywords: ['win', 'winner', 'champion', 'award'] },
	{ shortcode: 'medal', emoji: '🏅', keywords: ['win', 'gold', 'award'] },
	{ shortcode: 'crown', emoji: '👑', keywords: ['king', 'queen', 'royal', 'boss'] },
	{ shortcode: 'gem', emoji: '💎', keywords: ['diamond', 'jewel', 'rare', 'precious'] },
	{ shortcode: 'rocket', emoji: '🚀', keywords: ['launch', 'ship', 'fast', 'space', 'moon'] },
	{ shortcode: 'airplane', emoji: '✈️', keywords: ['travel', 'flight', 'trip'] },
	{ shortcode: 'car', emoji: '🚗', keywords: ['drive', 'ride'] },
	{ shortcode: 'music', emoji: '🎵', keywords: ['song', 'vibe', 'audio', 'note'] },
	{ shortcode: 'headphones', emoji: '🎧', keywords: ['music', 'listen', 'audio'] },
	{ shortcode: 'mic', emoji: '🎤', keywords: ['voice', 'sing', 'podcast', 'drop'] },
	{ shortcode: 'camera', emoji: '📷', keywords: ['photo', 'pic', 'snap'] },
	{ shortcode: 'video', emoji: '🎬', keywords: ['movie', 'film', 'action'] },
	{ shortcode: 'game', emoji: '🎮', keywords: ['gaming', 'controller', 'play'] },
	{ shortcode: 'soccer', emoji: '⚽', keywords: ['football', 'goal', 'sport'] },
	{ shortcode: 'basketball', emoji: '🏀', keywords: ['hoops', 'sport'] },
	{ shortcode: 'book', emoji: '📖', keywords: ['read', 'study', 'notes'] },
	{ shortcode: 'pen', emoji: '✍️', keywords: ['write', 'author', 'note'] },
	{ shortcode: 'bulb', emoji: '💡', keywords: ['idea', 'bright', 'tip', 'light'] },
	{ shortcode: 'laptop', emoji: '💻', keywords: ['code', 'dev', 'work', 'computer'] },
	{ shortcode: 'phone', emoji: '📱', keywords: ['mobile', 'call', 'text'] },
	{ shortcode: 'lock', emoji: '🔒', keywords: ['private', 'secure', 'locked'] },
	{ shortcode: 'key', emoji: '🔑', keywords: ['unlock', 'secret', 'access'] },
	{ shortcode: 'bell', emoji: '🔔', keywords: ['notify', 'notification', 'alert'] },
	{ shortcode: 'pin', emoji: '📌', keywords: ['pinned', 'save', 'note'] },
	{ shortcode: 'money', emoji: '💸', keywords: ['cash', 'rich', 'pay', 'flying'] },
	{ shortcode: 'dollar', emoji: '💵', keywords: ['cash', 'money'] },
	{ shortcode: 'chart', emoji: '📈', keywords: ['stonks', 'growth', 'up'] },
	{ shortcode: 'clock', emoji: '⏰', keywords: ['time', 'alarm', 'schedule', 'late'] },
	{ shortcode: 'hourglass', emoji: '⏳', keywords: ['wait', 'loading', 'time'] },
	{ shortcode: 'hammer', emoji: '🔨', keywords: ['build', 'fix', 'tool'] },
	{ shortcode: 'wrench', emoji: '🔧', keywords: ['fix', 'settings', 'tool'] },
	{ shortcode: 'shield', emoji: '🛡️', keywords: ['protect', 'defense', 'security'] },
	{ shortcode: 'pill', emoji: '💊', keywords: ['medicine', 'health'] },
	{ shortcode: 'compass', emoji: '🧭', keywords: ['explore', 'direction', 'map'] },
	{ shortcode: 'target', emoji: '🎯', keywords: ['bullseye', 'goal', 'hit', 'accurate'] },
	{ shortcode: 'dice', emoji: '🎲', keywords: ['random', 'luck', 'roll'] },
	{ shortcode: 'puzzle', emoji: '🧩', keywords: ['piece', 'solve', 'fit'] },
	{ shortcode: 'envelope', emoji: '✉️', keywords: ['mail', 'letter', 'message'] },
	{ shortcode: 'package', emoji: '📦', keywords: ['ship', 'release', 'box'] },
	{ shortcode: 'trash', emoji: '🗑️', keywords: ['delete', 'garbage', 'bin'] },
	{ shortcode: 'flag', emoji: '🚩', keywords: ['red_flag', 'warning', 'sus'] },
]

const SHORTCODE_MAP = new Map<string, string>()
for (const entry of EMOJI_CATALOG) {
	SHORTCODE_MAP.set(entry.shortcode, entry.emoji)
}

/**
 * Convert a Unicode emoji string into the lowercase hex codepoint sequence
 * used by Google Noto CDN (e.g. "💧" -> "1f4a7", "❤️‍🔥" -> "2764_fe0f_200d_1f525" / "2764_200d_1f525").
 */
export function emojiToCodepoints(emoji: string, stripFe0f = true): string[] {
	const cps: string[] = []
	for (const ch of Array.from(emoji)) {
		const cp = ch.codePointAt(0)
		if (cp === undefined) continue
		if (stripFe0f && cp === 0xfe0f) continue
		cps.push(cp.toString(16))
	}
	return cps
}

/** Google Noto Animated WebP (60fps, Apache 2.0, hosted on Google's global CDN) */
export function getNotoAnimatedUrl(emoji: string): string {
	const seq = emojiToCodepoints(emoji, true).join('_')
	return `https://fonts.gstatic.com/s/e/notoemoji/latest/${seq}/512.webp`
}

/** Google Noto Color 64px PNG (full 3,600+ Unicode coverage, Apache 2.0) */
export function getNotoStaticUrl(emoji: string): string {
	const seq = emojiToCodepoints(emoji, true).join('-')
	return `https://cdn.jsdelivr.net/npm/emoji-datasource-google@15.1.2/img/google/64/${seq}.png`
}

/**
 * Search the emoji catalog by shortcode or keyword.
 * Prefix matches rank first, then substring shortcode matches, then keyword matches.
 */
export function searchEmojis(query: string, limit = 10): EmojiEntry[] {
	const q = query.trim().toLowerCase()
	if (!q) return EMOJI_CATALOG.slice(0, limit)

	const prefix: EmojiEntry[] = []
	const contains: EmojiEntry[] = []
	const keyword: EmojiEntry[] = []

	for (const entry of EMOJI_CATALOG) {
		if (entry.shortcode.startsWith(q)) {
			prefix.push(entry)
		} else if (entry.shortcode.includes(q)) {
			contains.push(entry)
		} else if (entry.keywords.some((k) => k.startsWith(q) || k.includes(q))) {
			keyword.push(entry)
		}
	}

	return [...prefix, ...contains, ...keyword].slice(0, limit)
}

export interface EmojiTriggerMatch {
	/** Start index of the trigger token (at the `:`) */
	start: number
	/** End index (cursor position) */
	end: number
	/** Search query after `:` or `:/` */
	query: string
	/** Whether user typed `:/` prefix */
	hasSlash: boolean
}

/**
 * Detects an active `:query` or `:/query` emoji command right before the caret.
 * Ignores URLs like `https://` or `http://` by requiring start-of-string or whitespace before `:`.
 */
export function extractEmojiTrigger(text: string, cursorPos: number): EmojiTriggerMatch | null {
	const safePos = Math.max(0, Math.min(cursorPos, text.length))
	const before = text.slice(0, safePos)
	// Match start or whitespace, then `:` or `:/`, then 1..24 word/underscore/hyphen chars (or `:/` with 0+ chars)
	const match = before.match(/(?:^|\s)(:\/?)([a-zA-Z0-9_+-]*)$/)
	if (!match) return null

	const prefix = match[1] // ":" or ":/"
	const query = match[2] || ''
	const hasSlash = prefix === ':/'

	// For plain `:`, wait for at least 2 characters so normal typing like `time:` or `:)` isn't hijacked.
	// For `:/`, open immediately (even with 0 chars) so the user sees the bar right away!
	if (!hasSlash && query.length < 2) return null

	const tokenLen = prefix.length + query.length
	const start = safePos - tokenLen

	return {
		start,
		end: safePos,
		query,
		hasSlash,
	}
}

/**
 * Replace complete `:shortcode:` or `:/shortcode:` tokens in outgoing text
 * in case a user types the full command and presses Enter directly.
 */
export function replaceEmojiShortcodes(text: string): string {
	return text.replace(/(^|\s):\/?([a-zA-Z0-9_+-]{2,24}):(?=\s|$|[.,!?])/g, (full, lead: string, code: string) => {
		const hit = SHORTCODE_MAP.get(code.toLowerCase())
		return hit ? `${lead}${hit}` : full
	})
}

/**
 * Unicode Extended_Pictographic regex for matching single & ZWJ compound emojis in chat text.
 */
const EMOJI_SEQUENCE_RE =
	/(\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:\p{Emoji_Modifier})?)*)/gu

export interface EmojiTextToken {
	type: 'text' | 'emoji'
	value: string
}

export function tokenizeEmojiText(text: string): EmojiTextToken[] {
	if (!text) return []
	const tokens: EmojiTextToken[] = []
	let lastIndex = 0
	EMOJI_SEQUENCE_RE.lastIndex = 0

	let m: RegExpExecArray | null
	while ((m = EMOJI_SEQUENCE_RE.exec(text)) !== null) {
		if (m.index > lastIndex) {
			tokens.push({ type: 'text', value: text.slice(lastIndex, m.index) })
		}
		tokens.push({ type: 'emoji', value: m[0] })
		lastIndex = m.index + m[0].length
	}
	if (lastIndex < text.length) {
		tokens.push({ type: 'text', value: text.slice(lastIndex) })
	}
	return tokens
}

/**
 * Returns true if the message contains ONLY 1–3 emojis (and optional whitespace),
 * triggering Telegram-style large animated Noto emojis.
 */
export function getJumboEmojis(text: string): string[] | null {
	const trimmed = text.trim()
	if (!trimmed || trimmed.length > 36) return null
	const tokens = tokenizeEmojiText(trimmed)
	const emojis: string[] = []
	for (const t of tokens) {
		if (t.type === 'emoji') {
			emojis.push(t.value)
		} else if (t.value.trim().length > 0) {
			return null
		}
	}
	if (emojis.length >= 1 && emojis.length <= 3) return emojis
	return null
}
