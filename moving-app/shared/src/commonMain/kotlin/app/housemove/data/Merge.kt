package app.housemove.data

/**
 * Last-writer-wins merge. For every record id the copy with the newer
 * [Rec.updatedAt] is kept. The tie-break is deterministic, so two phones that
 * exchange data always end up with identical datasets regardless of who merges.
 */
fun <T : Rec> mergeList(a: List<T>, b: List<T>): List<T> {
    val out = LinkedHashMap<String, T>()
    for (x in a) out[x.id] = x
    for (y in b) {
        val x = out[y.id]
        out[y.id] = if (x == null) y else newer(x, y)
    }
    return out.values.toList()
}

/**
 * The newer copy. Of two copies of the same time (two phones changed the record at the same moment) a deletion wins;
 * otherwise they are told apart by what the newer copy decides ([ownPart]), never by what the merge then settles by
 * itself: the merged copy has those parts from wherever they stand, so it would compare differently with the same copy
 * at the next merge, and merging the same data again (an update file opened twice) would choose the other copy.
 *
 * A deletion of an item, container, room or photo may not stand, and is then undone ([keepDeletionsToTheRule]). So the
 * deletion that wins comes with the rest of the record from the copy that would have won without it: undone, it is the
 * same as at every other merge of the same copies.
 */
private fun <T : Rec> newer(x: T, y: T): T {
    if (x.updatedAt != y.updatedAt) return if (x.updatedAt > y.updatedAt) x else y
    if (x == y) return x
    val ox = ownPart(x)
    val oy = ownPart(y)
    if (x.deleted != y.deleted) {
        val dead = if (x.deleted) x else y
        val live = if (x.deleted) y else x
        val liveWins = if (x.deleted) oy > ox else ox > oy
        return if (liveWins) withDeletionOf(live, dead) ?: dead else dead
    }
    return when {
        ox != oy -> if (ox > oy) x else y
        else -> if (x.toString() >= y.toString()) x else y
    }
}

/** [live] deleted as [dead] is, for an item, container, room or photo; null for another record. */
@Suppress("UNCHECKED_CAST")
private fun <T : Rec> withDeletionOf(live: T, dead: T): T? = when (live) {
    is Item -> live.copy(deleted = true, deletedBy = (dead as Item).deletedBy)
    is Box -> live.copy(deleted = true, deletedBy = (dead as Box).deletedBy)
    is Room -> live.copy(deleted = true, deletedBy = (dead as Room).deletedBy)
    is Photo -> live.copy(deleted = true, deletedBy = (dead as Photo).deletedBy)
    else -> null
} as T?

/**
 * What the newer copy of a record decides at a merge, as text: the record without what the merge settles by itself,
 * which is each protected part (from the copy whose stamp stands), the hands (both copies' together), whether it is
 * deleted (by the rule of who may delete), its people's roles and phones, and what follows from other records (where a
 * thing in a container is, its damage and a container's contents). Blank for a record the merge takes whole from the
 * newer copy, and for one whose parts are all protected.
 */
internal fun ownPart(r: Rec): String = when (r) {
    is Item -> r.copy(
        disposition = Disposition.UNDECIDED, deadlineDay = null, decisionBy = Stamp(), destRoomId = null, roomBy = Stamp(),
        listed = false, gone = false, outcomeBy = Stamp(), handoverTo = null, paid = false, handoverBy = Stamp(), handedOver = false, handedOverBy = Stamp(),
        stage = Stage.AT_ORIGIN, tripId = null, whereBy = Stamp(), damaged = false, damageNote = "", hands = emptyList(), deleted = false, deletedBy = Stamp(),
    ).toString()
    is Box -> r.copy(
        stage = Stage.AT_ORIGIN, tripId = null, whereBy = Stamp(), contents = "", damaged = false, damageNote = "",
        hands = emptyList(), deleted = false, deletedBy = Stamp(),
    ).toString()
    is Room -> r.copy(hands = emptyList(), deleted = false, deletedBy = Stamp()).toString()
    is Photo -> r.copy(hands = emptyList(), deleted = false, deletedBy = Stamp()).toString()
    is BoxEntry -> r.copy(hands = emptyList()).toString()
    is Damage -> r.copy(cleared = false, clearedBy = Stamp()).toString()
    is Person -> r.copy(role = Role.HELPER, removed = false, grants = emptyList(), phones = emptyList(), deleted = false).toString()
    else -> ""
}

/** Like [mergeList], but [f] sees both phones' copies of each record and decides what is kept (null: nothing). */
private inline fun <T : Rec> mergeEach(a: List<T>, b: List<T>, f: (x: T?, y: T?, newer: T) -> T?): List<T> {
    if (a.isEmpty() && b.isEmpty()) return a
    val mine = HashMap<String, T>(a.size * 2)
    val theirs = HashMap<String, T>(b.size * 2)
    for (x in a) mine[x.id] = x
    for (y in b) theirs[y.id] = y
    val out = ArrayList<T>(a.size + b.size)
    for (w in mergeList(a, b)) f(mine[w.id], theirs[w.id], w)?.let { out += it }
    return out
}

/**
 * One protected part of a record (see Rules.kt): where its stamp is, the check
 * value over its values, and whether the person on a stamp was allowed to set it.
 * A change that carries a name and a check value that holds, but whose author was not
 * allowed to make it, is noted in [refusals] as [what], with [tried] saying what it was.
 */
private class Guarded<T : Rec>(
    val roles: Roles, val stamp: (T) -> Stamp, val sum: (T) -> String, val allowed: (T, Stamp) -> Boolean,
    val refusals: Refusals? = null, val what: String = "", val tried: (T) -> String = { "change {}" },
) {
    constructor(roles: Roles, part: Protected<T>, allowed: (T, Stamp) -> Boolean, refusals: Refusals, what: String, tried: (T) -> String) :
        this(roles, part.stamp, part.sum, allowed, refusals, what, tried)

    fun good(r: T?): Boolean {
        if (r == null) return false
        val s = stamp(r)
        if (s.sum.isEmpty()) return s.by.isEmpty() // never stamped: data from before there were roles
        if (s.sum != sum(r)) return false // the values were changed without a new stamp
        // Set in nobody's name: that counts from a time when the move had no Organiser to ask, and not otherwise.
        if (s.by.isEmpty()) return roles.nobodyToAsk(s.at)
        if (allowed(r, s)) return true
        refusals?.add(what, r.id, s, tried(r))
        return false
    }

    /**
     * The copy whose values for this part stand: the one with the newest stamp that was allowed.
     * Null when neither copy was set by someone with the right to. [newer] is the copy that wins
     * for the rest of the record; it also settles parts nobody has stamped with a name.
     */
    fun pick(x: T?, y: T?, newer: T): T? = newest(listOfNotNull(x, y), newer)

    /** [pick] among any number of copies. Every one is judged, so each that was not allowed is noted. */
    fun newest(copies: List<T>, newer: T?): T? {
        var best: T? = null
        for (c in copies) if (good(c)) best = best?.let { better(it, c, newer) } ?: c
        return best
    }

    private fun better(x: T, y: T, newer: T?): T {
        val sx = stamp(x)
        val sy = stamp(y)
        return when {
            sx.at != sy.at -> if (sx.at > sy.at) x else y
            sx.sum.isEmpty() != sy.sum.isEmpty() -> if (sx.sum.isEmpty()) y else x
            sx == sy || (sx.by.isEmpty() && sy.by.isEmpty()) -> if (y === newer) y else x
            sx.by != sy.by -> if (sx.by > sy.by) x else y
            else -> if (sx.sum >= sy.sum) x else y
        }
    }
}

private fun mergeMove(a: MoveInfo, b: MoveInfo, roles: Roles, refusals: Refusals): MoveInfo {
    val newer = when {
        a.updatedAt != b.updatedAt -> if (a.updatedAt > b.updatedAt) a else b
        else -> if (a.toString() >= b.toString()) a else b
    }
    // MoveInfo is not a record with an id; the check is made here, as Guarded makes it for records.
    fun good(m: MoveInfo): Boolean {
        val s = m.changedBy
        if (s.sum.isEmpty()) return s.by.isEmpty()
        if (s.sum != m.settingsSum()) return false
        if (s.by.isEmpty()) return roles.nobodyToAsk(s.at)
        return roles.organiserAt(s.by, s.at).also { if (!it) refusals.add("settings", "move", s, "change the move settings") }
    }
    val ga = good(a)
    val gb = good(b)
    val from = when {
        ga && gb -> when {
            a.changedBy.at != b.changedBy.at -> if (a.changedBy.at > b.changedBy.at) a else b
            a.changedBy.sum.isEmpty() != b.changedBy.sum.isEmpty() -> if (a.changedBy.sum.isEmpty()) b else a
            a.changedBy == b.changedBy || (a.changedBy.by.isEmpty() && b.changedBy.by.isEmpty()) -> newer
            a.changedBy.by != b.changedBy.by -> if (a.changedBy.by > b.changedBy.by) a else b
            else -> if (a.changedBy.sum >= b.changedBy.sum) a else b
        }
        ga -> a
        gb -> b
        else -> newer
    }
    val printed = maxOf(a.labelsPrinted, b.labelsPrinted)
    return if (from.updatedAt == newer.updatedAt && from.labelsPrinted == printed) from else from.copy(updatedAt = newer.updatedAt, labelsPrinted = printed)
}

/**
 * The move's internet mailbox (from 2.5): the newest setting an Organiser made (or anyone while the move had no Organiser),
 * by the time of its stamp. A setting nobody had the right to make counts for nothing. The same on every phone whichever
 * copy is whose.
 */
private fun mergeMailbox(a: MailboxSetting, b: MailboxSetting, roles: Roles): MailboxSetting {
    if (a == b) return a
    fun good(m: MailboxSetting): Boolean {
        val s = m.setBy
        if (m == MailboxSetting()) return true
        if (s.sum != m.settingSum()) return false
        if (s.by.isEmpty()) return roles.nobodyToAsk(s.at)
        return roles.organiserAt(s.by, s.at)
    }
    val ga = good(a)
    val gb = good(b)
    return when {
        ga && gb -> when {
            a.setBy.at != b.setBy.at -> if (a.setBy.at > b.setBy.at) a else b
            else -> if (a.toString() >= b.toString()) a else b
        }
        ga -> a
        gb -> b
        else -> MailboxSetting()
    }
}

private val CLASS = mapOf(
    ProposalState.WAITING to 0, ProposalState.OVERTAKEN to 1, ProposalState.NOT_CHOSEN to 1,
    ProposalState.APPROVED to 2, ProposalState.DECLINED to 2,
)

/**
 * Suggestions. One made by someone who could not make it is left out of every
 * list: it is kept deleted, in nobody's name, not dropped. Whether they could
 * can look otherwise once the phone hears more (that whoever changed their role
 * had already lost the right to), and the suggestion then stands again, worked
 * out afresh at every merge. Its state is taken from the copy an Organiser set;
 * an approval or decline beats a state that merely followed from other changes,
 * and a state nobody had the right to set falls back to waiting. An approval or
 * decline that does not count for now is set aside ([Aside.proposals]), except of
 * a request to delete something: the deletion that came with it is undone
 * ([keepDeletionsToTheRule]), so the request has to be there to answer again.
 */
private fun mergeProposals(a: AppData, b: AppData, roles: Roles, possible: PossibleRoles, refusals: Refusals): Pair<List<Proposal>, List<Proposal>> {
    fun good(p: Proposal): Boolean {
        if (p.decided.sum != p.stateSum()) return false // the state or what was proposed changed without a stamp
        // An approval or refusal in nobody's name only counts from a time when there was no Organiser to give it.
        if (p.decided.by.isEmpty()) return CLASS.getValue(p.state) < 2 || roles.nobodyToAsk(p.decided.at)
        return roles.organiserAt(p.decided.by, p.decided.at).also {
            if (!it) refusals.add("approval", p.id, p.decided, if (p.state == ProposalState.DECLINED) "decline a suggestion" else "approve a suggestion")
        }
    }
    /** Withdrawn by the person who made it, with the stamp to show it. */
    fun withdrawnRightly(p: Proposal?): Boolean = p != null && p.deleted && p.withdrawn.by.isNotEmpty() && p.withdrawn.by == p.by && p.withdrawn.sum == p.withdrawnSum()
    fun better(x: Proposal, y: Proposal, newer: Proposal): Proposal {
        val cx = CLASS.getValue(x.state)
        val cy = CLASS.getValue(y.state)
        return when {
            cx != cy -> if (cx > cy) x else y
            x.decided.at != y.decided.at -> if (x.decided.at > y.decided.at) x else y
            x.decided == y.decided -> if (y === newer) y else x
            x.decided.by != y.decided.by -> if (x.decided.by > y.decided.by) x else y
            else -> if (x.decided.sum >= y.decided.sum) x else y
        }
    }
    val kept = (a.aside.proposals + b.aside.proposals).groupBy { it.id }
    val rest = ArrayList<Proposal>()
    val merged = mergeEach(a.proposals, b.proposals) { x, y, newer ->
        val role = roles.at(newer.by, newer.createdAt)
        val rightful = role != null && (role != Role.HELPER || newer.kind == ProposalKind.QUESTION)
        if (!rightful) {
            val tried = when (newer.kind) {
                ProposalKind.COST -> "suggest a cost"
                ProposalKind.TASK -> "suggest a task"
                ProposalKind.ITEM_ROOM -> "suggest a room for {}"
                else -> "make a suggestion about {}"
            }
            // About the thing it names, so the Organisers see which; a cost is never named.
            refusals.add("suggestion", if (newer.kind == ProposalKind.COST) "" else newer.targetId, Stamp(newer.by, newer.createdAt), tried)
        }
        // What is suggested never changes, so a state that was set aside is one of this suggestion as it is now.
        val copies = listOfNotNull(x, y) + kept[newer.id].orEmpty().map { newer.copy(state = it.state, reason = it.reason, decided = it.decided) }
        var stands: Proposal? = null
        for (p in copies) if (good(p)) stands = stands?.let { better(it, p, newer) } ?: p
        val from = stands ?: newer.copy(state = ProposalState.WAITING, reason = "").let { it.copy(decided = Stamp(sum = it.stateSum())) }
        for (p in copies) {
            if (p.decided == from.decided || !p.answeredBySomeone() || p.decided.sum != p.stateSum()) continue
            if (if (good(p)) possible.severalOrganisers else possible.organiser(p.decided.by, p.decided.at)) rest += STATE.alone(p)
        }
        // A suggestion is only ever deleted by its author withdrawing it while it waited, or here, while its author
        // could not make it as far as this merge knows. An approval or a decline made meanwhile on another phone stands
        // instead of a withdrawal, whichever came later: it may already have changed what the suggestion was about.
        val withdrawal = if (withdrawnRightly(x)) x else if (withdrawnRightly(y)) y else null
        val gone = !rightful || (withdrawal != null && CLASS.getValue(from.state) < 2)
        val withdrawn = withdrawal?.withdrawn ?: from.withdrawn
        if (from.updatedAt == newer.updatedAt && from.deleted == gone && from.withdrawn == withdrawn) from
        else from.copy(updatedAt = newer.updatedAt, deleted = gone, withdrawn = withdrawn)
    }
    return merged to STATE.tidy(rest)
}

/**
 * Did someone approve or decline this suggestion, so that how is worth keeping when it does not stand? Any other state follows
 * from other changes and is worked out from them again. Not of a request to delete something (see [mergeProposals]).
 */
private fun Proposal.answeredBySomeone(): Boolean = CLASS.getValue(state) == 2 && decided.by.isNotEmpty() && !deletes

/** Two phones' copies of the same records: each keeps every hand either copy knows of. */
private inline fun <T : Rec> keepHands(a: List<T>, b: List<T>, merged: List<T>, hands: (T) -> List<String>, with: (T, List<String>) -> T): List<T> {
    if (a.isEmpty() || b.isEmpty()) return merged
    val mine = HashMap<String, T>(a.size * 2)
    for (x in a) mine[x.id] = x
    val theirs = HashMap<String, T>(b.size * 2)
    for (y in b) theirs[y.id] = y
    return merged.mapChanged { r ->
        val x = mine[r.id]
        val y = theirs[r.id]
        if (x == null || y == null) return@mapChanged r
        val all = joinHands(hands(x), hands(y))
        if (all == hands(r)) r else with(r, all)
    }
}

/**
 * Deletions of items, containers, rooms and photos that the rule does not allow (see Deleting.kt)
 * are undone: the record comes back as it was when it was deleted. Bringing one thing back can
 * show that another was not its deleter's to delete (an item comes back into a room), so this
 * goes round until nothing more comes back. It is worked out from the merged data alone, so
 * every phone that holds the same reaches the same.
 */
internal fun keepDeletionsToTheRule(d: AppData, roles: Roles): AppData = keepDeletionsToTheRule(d, roles, null)

private fun keepDeletionsToTheRule(d: AppData, roles: Roles, refusals: Refusals?): AppData {
    fun doubtful(x: Owned): Boolean {
        if (!x.deleted) return false
        val s = x.deletedBy
        if (s.sum.isEmpty() && s.by.isEmpty()) return false // from before there were roles
        return !(s.sum == deletedSum() && (s.by.isEmpty() && s.at == 0L || roles.organiserAt(s.by, s.at)))
    }
    if (d.items.none(::doubtful) && d.boxes.none(::doubtful) && d.rooms.none(::doubtful) && d.photos.none(::doubtful)) return d
    var cur = d
    while (true) {
        val hands = HandsOn(cur)
        var back = false
        fun <T : Owned> List<T>.checked(): List<T> = mapChanged { x ->
            if (doubtful(x) && !deletionStands(x, roles, hands)) {
                if (x.deletedBy.sum == deletedSum() && !(x is Photo && x.kind in HIDDEN_FROM_HELPERS)) refusals?.add("delete", x.id, x.deletedBy, "delete {}")
                x.undeleted().also { back = true }
            } else x
        }
        val next = cur.copy(items = cur.items.checked(), boxes = cur.boxes.checked(), rooms = cur.rooms.checked(), photos = cur.photos.checked())
        if (!back) return cur
        cur = next
    }
}

private fun mergeItems(a: AppData, b: AppData, rights: Rights, rooms: List<Room>, refusals: Refusals): Pair<List<Item>, List<Item>> {
    val roles = rights.roles
    val kept = a.aside.items + b.aside.items
    val organiser = { _: Item, s: Stamp -> roles.organiserAt(s.by, s.at) }
    val couldDecide = { _: Item, s: Stamp -> rights.possible.organiser(s.by, s.at) }
    val decision = Versions(DECISION, Guarded(roles, DECISION, organiser, refusals, "decision") { decideVerb(it.disposition) }, kept, rights, couldDecide)
    val room = Versions(ROOM, Guarded(roles, ROOM, organiser, refusals, "room") { "choose the room {} goes to" }, kept, rights, couldDecide)
    var decided = Stamp()
    var disposition = Disposition.UNDECIDED
    val carriedOut = { item: Item, s: Stamp -> rights.carriedOut(ProposalKind.ITEM_DECISION, item.id, s, decided) }
    val couldCarryOut = { item: Item, s: Stamp -> rights.couldCarryOut(ProposalKind.ITEM_DECISION, item.id, s) }
    val outcome = Versions(OUTCOME, Guarded(roles, OUTCOME, carriedOut, refusals, "outcome") { outcomeVerb(it) }, kept, rights, couldCarryOut)
    val handover = Versions(HANDOVER, Guarded(roles, HANDOVER, carriedOut, refusals, "handover") { "arrange the hand-over of {}" }, kept, rights, couldCarryOut)
    val handed = Versions(HANDED, Guarded(roles, HANDED, { _, s ->
        roles.organiserAt(s.by, s.at) || (roles.memberAt(s.by, s.at) && (disposition == Disposition.SELL || disposition == Disposition.DONATE))
    }, refusals, "handed") { if (it.handedOver) "mark {} handed over" else "mark {} not handed over" }, kept, rights) { _, s -> rights.possible.member(s.by, s.at) }
    val where = Guarded<Item>(roles, { it.whereBy }, { it.whereSum() }, { _, s -> roles.memberAt(s.by, s.at) }, refusals, "where") { "move {}" }
    val items = mergeEach(a.items, b.items) { x, y, newer ->
        var r = newer
        val d = decision.pick(x, y, newer)
        if (d == null) r = r.copy(disposition = Disposition.UNDECIDED, deadlineDay = null).let { it.copy(decisionBy = Stamp(sum = it.decisionSum())) }
        else if (d !== newer) r = r.copy(disposition = d.disposition, deadlineDay = d.deadlineDay, decisionBy = d.decisionBy)
        val p = room.pick(x, y, newer)
        if (p == null) r = r.copy(destRoomId = rooms.firstOrNull { it.id == r.originRoomId && !it.deleted }?.mapsTo).let { it.copy(roomBy = Stamp(sum = it.roomSum())) }
        else if (p !== newer) r = r.copy(destRoomId = p.destRoomId, roomBy = p.roomBy)
        decided = r.decisionBy
        disposition = r.disposition
        val o = outcome.pick(x, y, newer)
        if (o == null) r = r.copy(listed = false, gone = false).let { it.copy(outcomeBy = Stamp(sum = it.outcomeSum())) }
        else if (o !== newer) r = r.copy(listed = o.listed, gone = o.gone, outcomeBy = o.outcomeBy)
        val h = handover.pick(x, y, newer)
        if (h == null) r = r.copy(handoverTo = null, paid = false).let { it.copy(handoverBy = Stamp(sum = it.handoverSum())) }
        else if (h !== newer) r = r.copy(handoverTo = h.handoverTo, paid = h.paid, handoverBy = h.handoverBy)
        val g = handed.pick(x, y, newer)
        if (g == null) r = r.copy(handedOver = false).let { it.copy(handedOverBy = Stamp(sum = it.handedOverSum())) }
        else if (g !== newer) r = r.copy(handedOver = g.handedOver, handedOverBy = g.handedOverBy)
        // Where it is: the newest move anyone in the move made, on or back. With no such stamp the newer copy says.
        val w = where.pick(x, y, newer)
        if (w != null && w !== newer) r = r.copy(stage = w.stage, tripId = w.tripId, whereBy = w.whereBy)
        r
    }
    return items to listOf(decision, room, outcome, handover, handed).flatMap { it.others() }
}

/** Containers: where each is has its own stamp, as for items; the rest is the newer copy's. */
private fun mergeBoxes(a: List<Box>, b: List<Box>, roles: Roles, refusals: Refusals): List<Box> {
    val where = Guarded<Box>(roles, { it.whereBy }, { it.whereSum() }, { _, s -> roles.memberAt(s.by, s.at) }, refusals, "where") { "move {}" }
    return mergeEach(a, b) { x, y, newer ->
        val w = where.pick(x, y, newer)
        if (w == null || w === newer) newer else newer.copy(stage = w.stage, tripId = w.tripId, whereBy = w.whereBy)
    }
}

/**
 * What Helpers are not sent. Never a Helper's to write: details are an Organiser's or a Decider's, the asking
 * price goes with the decision (an Organiser's), and what it sold for with carrying the sale out.
 */
private fun mergeHidden(a: AppData, b: AppData, rights: Rights, items: Map<String, Item>, refusals: Refusals): Pair<List<Hidden>, List<Hidden>> {
    val roles = rights.roles
    val kept = a.aside.hidden + b.aside.hidden
    val details = Versions(DETAILS, Guarded(roles, DETAILS, { _, s ->
        roles.at(s.by, s.at).let { it == Role.ORGANISER || it == Role.DECIDER }
    }, refusals, "details") { "change the make, model, serial number or value of {}" }, kept, rights) { _, s -> rights.possible.decider(s.by, s.at) }
    val price = Versions(PRICE, Guarded(roles, PRICE, { _, s -> roles.organiserAt(s.by, s.at) }, refusals, "price") { "set the asking price of {}" }, kept, rights) { _, s ->
        rights.possible.organiser(s.by, s.at)
    }
    var decided = Stamp()
    val sale = Versions(SALE, Guarded(roles, SALE, { h, s -> rights.carriedOut(ProposalKind.ITEM_DECISION, h.id, s, decided) }, refusals, "sale") { "record what {} sold for" }, kept, rights) { h, s ->
        rights.couldCarryOut(ProposalKind.ITEM_DECISION, h.id, s)
    }
    val hidden = mergeEach(a.hidden, b.hidden) { x, y, newer ->
        var r = newer
        val d = details.pick(x, y, newer)
        if (d == null) r = r.copy(value = null, make = "", model = "", serial = "", boughtDay = null, warrantyDay = null).let { it.copy(detailsBy = Stamp(sum = it.detailsSum())) }
        else if (d !== newer) r = r.copy(value = d.value, make = d.make, model = d.model, serial = d.serial, boughtDay = d.boughtDay, warrantyDay = d.warrantyDay, detailsBy = d.detailsBy)
        val p = price.pick(x, y, newer)
        if (p == null) r = r.copy(price = null).let { it.copy(priceBy = Stamp(sum = it.priceSum())) }
        else if (p !== newer) r = r.copy(price = p.price, priceBy = p.priceBy)
        decided = items[r.id]?.decisionBy ?: Stamp()
        val s = sale.pick(x, y, newer)
        if (s == null) r = r.copy(soldFor = null).let { it.copy(saleBy = Stamp(sum = it.saleSum())) }
        else if (s !== newer) r = r.copy(soldFor = s.soldFor, saleBy = s.saleBy)
        r
    }
    return hidden to listOf(details, price, sale).flatMap { it.others() }
}

/** Amounts to collect at a hand-over: whoever may arrange the hand-over (as for carrying the sale out). */
private fun mergeCollect(a: AppData, b: AppData, rights: Rights, items: Map<String, Item>, refusals: Refusals): Pair<List<Collect>, List<Collect>> {
    var decided = Stamp()
    val by = Versions(
        COLLECT, Guarded(rights.roles, COLLECT, { c, s -> rights.carriedOut(ProposalKind.ITEM_DECISION, c.id, s, decided) }, refusals, "collect") { "arrange the hand-over of {}" },
        a.aside.collect + b.aside.collect, rights,
    ) { c, s -> rights.couldCarryOut(ProposalKind.ITEM_DECISION, c.id, s) }
    val collect = mergeEach(a.collect, b.collect) { x, y, newer ->
        decided = items[newer.id]?.decisionBy ?: Stamp()
        val c = by.pick(x, y, newer)
        when {
            c == null -> newer.copy(to = "", amount = null).let { it.copy(by = Stamp(sum = it.collectSum())) }
            c !== newer -> newer.copy(to = c.to, amount = c.amount, by = c.by)
            else -> newer
        }
    }
    return collect to by.others()
}

/**
 * Damage reports. Anyone in the move reports damage, and each report is its own record, so two phones
 * reporting apart keep both. Clearing one is an Organiser's, with a stamp; until then the report carries its
 * reporter's own stamp, which no one else's "not cleared" can stand in for.
 */
private fun mergeDamage(a: List<Damage>, b: List<Damage>, roles: Roles, refusals: Refusals): List<Damage> {
    val cleared = Guarded<Damage>(roles, { it.clearedBy }, { it.clearedSum() }, { x, s ->
        roles.organiserAt(s.by, s.at) || (!x.cleared && s.by == x.by && s.at == x.at)
    }, refusals, "cleared") { if (it.cleared) "clear a damage report on {}" else "reopen a damage report on {}" }
    return mergeEach(a, b) { x, y, newer ->
        val c = cleared.pick(x, y, newer)
        when {
            c == null -> newer.copy(cleared = false).let { it.copy(clearedBy = Stamp(it.by, it.at, it.clearedSum())) }
            c !== newer -> newer.copy(cleared = c.cleared, clearedBy = c.clearedBy)
            else -> newer
        }
    }
}

/**
 * Contents lines: the newer copy of each line, so a removed line (its tombstone is newer) never comes back
 * from an older copy, and the same words in a box are one line however many phones added them. Lines made
 * from a box's 2.0 text at the upgrade are kept only from the newest such text of that box, as 2.0 itself
 * would have kept only the newer box; lines added since are always kept.
 */
private fun mergeLines(a: List<ContentsLine>, b: List<ContentsLine>): List<ContentsLine> {
    val merged = mergeList(a, b)
    if (merged.none { it.batch != 0L }) return merged
    val newest = HashMap<String, Long>()
    for (l in merged) if (l.batch != 0L) newest[l.boxId] = newest[l.boxId]?.let { maxOf(it, l.batch) } ?: l.batch
    return merged.filter { it.batch == 0L || it.batch == newest[it.boxId] }
}

// ---- the version that stands, and the others ---------------------------------

/** How many versions of one part of a record are kept beside the one that stands. Far more than anyone makes of one, so none that matters is let go. */
internal const val VERSIONS_KEPT = 20

/**
 * One protected part of a record, as versions of it are kept: where its stamp is, the check value over its values, and how to
 * make a record that holds nothing [alone] but this part, with the time of its stamp and not of the merges it has been through.
 * [unset] is a record on which nobody has set it. A version is what the part was under one stamp.
 */
private class Protected<T : Rec>(val stamp: (T) -> Stamp, val sum: (T) -> String, unset: T, val alone: (T) -> T) {
    private val nothing = sum(unset)

    /** Is there anything to keep: the check value holds (one that does not never comes to stand, whatever news arrives), and somebody set the part? */
    fun says(v: T): Boolean = stamp(v).let { it.sum.isNotEmpty() && it.sum == sum(v) && (it.by.isNotEmpty() || it.sum != nothing) }

    /** [all] as they are kept: each version once, the newest first. So the same versions are kept the same whatever order they come in. */
    fun tidy(all: List<T>): List<T> {
        if (all.isEmpty()) return all
        var id = ""
        var n = 0
        return all.distinctBy { it.id to stamp(it) }.sortedWith(
            compareBy<T> { it.id }.thenByDescending { stamp(it).at }.thenByDescending { stamp(it).by }.thenByDescending { stamp(it).sum },
        ).filter { v ->
            if (v.id != id) n = 0
            id = v.id
            n++ < VERSIONS_KEPT
        }
    }

    /** What this part was on the records of [was] that have it otherwise in [now]. */
    fun replaced(was: Map<String, T>, now: List<T>): List<T> = now.mapNotNull { r ->
        was[r.id]?.takeIf { it !== r && stamp(it) != stamp(r) && says(it) }?.let(alone)
    }
}

// A task and a cost are nothing but their protected parts: what it says, and whether it is done or paid.
private val PLAN = Protected<Task>({ it.planBy }, { it.planSum() }, Task("", "")) { it.copy(done = false, doneBy = Stamp(), updatedAt = it.planBy.at) }
private val DONE = Protected<Task>({ it.doneBy }, { it.doneSum() }, Task("", "")) { Task(it.id, "", done = it.done, doneBy = it.doneBy, updatedAt = it.doneBy.at) }
private val COST = Protected<Expense>({ it.costBy }, { it.costSum() }, Expense("")) { it.copy(planned = false, paidBy = Stamp(), updatedAt = it.costBy.at) }
private val PAID = Protected<Expense>({ it.paidBy }, { it.paidSum() }, Expense("", planned = true)) { Expense(it.id, planned = it.planned, paidBy = it.paidBy, updatedAt = it.paidBy.at) }

private val DECISION = Protected<Item>({ it.decisionBy }, { it.decisionSum() }, Item("")) {
    Item(it.id, disposition = it.disposition, deadlineDay = it.deadlineDay, decisionBy = it.decisionBy, updatedAt = it.decisionBy.at)
}
private val ROOM = Protected<Item>({ it.roomBy }, { it.roomSum() }, Item("")) { Item(it.id, destRoomId = it.destRoomId, roomBy = it.roomBy, updatedAt = it.roomBy.at) }
private val OUTCOME = Protected<Item>({ it.outcomeBy }, { it.outcomeSum() }, Item("")) { Item(it.id, listed = it.listed, gone = it.gone, outcomeBy = it.outcomeBy, updatedAt = it.outcomeBy.at) }
private val HANDOVER = Protected<Item>({ it.handoverBy }, { it.handoverSum() }, Item("")) { Item(it.id, handoverTo = it.handoverTo, paid = it.paid, handoverBy = it.handoverBy, updatedAt = it.handoverBy.at) }
private val HANDED = Protected<Item>({ it.handedOverBy }, { it.handedOverSum() }, Item("")) { Item(it.id, handedOver = it.handedOver, handedOverBy = it.handedOverBy, updatedAt = it.handedOverBy.at) }
private val ITEM_PARTS = listOf(DECISION, ROOM, OUTCOME, HANDOVER, HANDED)

private val DETAILS = Protected<Hidden>({ it.detailsBy }, { it.detailsSum() }, Hidden("")) {
    it.copy(price = null, priceBy = Stamp(), soldFor = null, saleBy = Stamp(), updatedAt = it.detailsBy.at, deleted = false)
}
private val PRICE = Protected<Hidden>({ it.priceBy }, { it.priceSum() }, Hidden("")) { Hidden(it.id, price = it.price, priceBy = it.priceBy, updatedAt = it.priceBy.at) }
private val SALE = Protected<Hidden>({ it.saleBy }, { it.saleSum() }, Hidden("")) { Hidden(it.id, soldFor = it.soldFor, saleBy = it.saleBy, updatedAt = it.saleBy.at) }
private val HIDDEN_PARTS = listOf(DETAILS, PRICE, SALE)

private val COLLECT = Protected<Collect>({ it.by }, { it.collectSum() }, Collect("")) { it.copy(updatedAt = it.by.at, deleted = false) }

/** How a suggestion was approved or declined. It is kept with the whole suggestion, which its check value is over. */
private val STATE = Protected<Proposal>({ it.decided }, { it.stateSum() }, Proposal("")) { it.copy(withdrawn = Stamp(), updatedAt = it.decided.at, deleted = false) }

/** Who had the right to what at a merge, on the news it has, and who could turn out to have had it once more arrives. */
private class Rights(val roles: Roles, val possible: PossibleRoles, proposals: List<Proposal>) {
    private val approvals = Approvals(proposals)

    /** Who has suggested what, whatever became of it. */
    private val suggested = proposals.mapTo(HashSet()) { Triple(it.kind, it.targetId, it.by) }

    /** Carrying out what was decided ([standing]) on a thing or a cost: an Organiser may, and a Decider with an approved suggestion of theirs for it. */
    fun carriedOut(kind: ProposalKind, targetId: String, s: Stamp, standing: Stamp): Boolean = when (roles.at(s.by, s.at)) {
        Role.ORGANISER -> true
        Role.DECIDER -> approvals.coveredThen(kind, targetId, s, standing)
        else -> false
    }

    fun couldCarryOut(kind: ProposalKind, targetId: String, s: Stamp): Boolean =
        possible.organiser(s.by, s.at) || (possible.decider(s.by, s.at) && Triple(kind, targetId, s.by) in suggested)
}

/**
 * One part at a merge, with the versions of it both phones have [kept] so far. Of every version either phone holds, the newest
 * made by someone who had the right to stands ([pick]); [guard] judges each.
 *
 * Who had the right goes by the news of roles this merge has, and more may be on its way: that whoever took someone's right
 * away had already lost their own, that someone was let back in, or that the author of the version that stands had been
 * removed. So no version is lost to it: those that do not stand are kept beside the ones that do ([others]), and which one
 * stands is worked out afresh at every merge. What is kept hangs only on which versions the two phones hold, never on the
 * order the news came in, so all phones end up with the same.
 *
 * A version is let go only when no news can make it stand: its check value does not hold, or nobody could have given its author
 * the right to it by then ([could]). One that had the right but gave way to a later one stands again only if that turns out not
 * to count, which takes another Organiser; with a single one there is no such news, and it is not kept.
 */
private class Versions<T : Rec>(private val part: Protected<T>, private val guard: Guarded<T>, kept: List<T>, private val rights: Rights, private val could: (T, Stamp) -> Boolean) {
    private val kept: Map<String, List<T>> = if (kept.isEmpty()) emptyMap() else kept.filter(part::says).groupBy { it.id }
    private val met = HashSet<String>()
    private val rest = ArrayList<T>()

    /** The records there are versions of, and when the newest of them was made. */
    val ids: Set<String> get() = kept.keys
    fun newestAt(id: String): Long = kept[id]?.maxOf { it.updatedAt } ?: 0

    /** The version that stands: of the copies that came in ([x] and [y]), or one that was kept. Null when nobody with the right to ever set this part. */
    fun pick(x: T?, y: T?, newer: T?, id: String = newer!!.id): T? {
        val all = all(id, x, y)
        val v = guard.newest(all, newer)
        val stands = v?.let(part.stamp)
        for (o in all) if (part.stamp(o) != stands && part.says(o) && (if (guard.good(o)) rights.possible.severalOrganisers else could(o, part.stamp(o)))) rest += part.alone(o)
        return v
    }

    /** Keep every version of this part of a record that does not itself stand. */
    fun leave(x: T?, y: T?, id: String) {
        for (o in all(id, x, y)) if (part.says(o) && could(o, part.stamp(o))) rest += part.alone(o)
    }

    private fun all(id: String, x: T?, y: T?): List<T> {
        met += id
        return listOfNotNull(x, y) + kept[id].orEmpty()
    }

    /** What is kept from this merge on. */
    fun others(): List<T> {
        for ((id, versions) in kept) if (id !in met) rest += versions
        return part.tidy(rest)
    }
}

/**
 * [now], after a change made on this phone to [was]: what each part that changed was before is kept with its other versions, as
 * a merge keeps it.
 */
internal fun keepVersions(was: AppData, now: AppData): AppData {
    if (now.tasks === was.tasks && now.expenses === was.expenses && now.items === was.items && now.hidden === was.hidden &&
        now.collect === was.collect && now.proposals === was.proposals
    ) return now
    if (!PossibleRoles(now.everyone, Roles(now.everyone).founder).severalOrganisers) return now
    /** [kept] with what [parts] were before, each part's versions together, as [Versions.others] leaves them. */
    fun <T : Rec> List<T>.with(before: List<T>, after: List<T>, parts: List<Protected<T>>, worth: (T) -> Boolean = { true }): List<T> {
        if (before === after) return this
        val old = before.filter(worth).associateBy { it.id }
        val more = parts.map { it.replaced(old, after) }
        return if (more.all { it.isEmpty() }) this else parts.withIndex().flatMap { (n, p) -> p.tidy(filter(p::says) + more[n]) }
    }
    val kept = now.aside
    val aside = kept.copy(
        items = kept.items.with(was.items, now.items, ITEM_PARTS),
        hidden = kept.hidden.with(was.hidden, now.hidden, HIDDEN_PARTS),
        collect = kept.collect.with(was.collect, now.collect, listOf(COLLECT)),
        proposals = kept.proposals.with(was.proposals, now.proposals, listOf(STATE)) { it.answeredBySomeone() },
        paid = kept.paid.with(was.expenses, now.expenses, listOf(PAID)),
        done = kept.done.with(was.tasks, now.tasks, listOf(DONE)),
    )
    val tasks = now.taskVersions.with(was.tasks, now.tasks, listOf(PLAN))
    val costs = now.costVersions.with(was.expenses, now.expenses, listOf(COST))
    return if (aside == kept && tasks === now.taskVersions && costs === now.costVersions) now else now.copy(taskVersions = tasks, costVersions = costs, aside = aside)
}

/**
 * Tasks or costs: each as its newest version by someone who had the right to make it has it ([said]). One that nobody with the
 * right to ever made is not among them at all, and what is known of it is kept. [settle] finishes the one that stands: whether
 * it is done or paid, by the newest of all the versions of that ([settled]) whose author could say so of it, or null when there
 * is none. That is judged by what the version that stands says, which [about] is told first (null: none does). The first
 * phones to keep versions of tasks and costs kept with each whether it was done or paid; that is read from there too.
 */
private fun <T : Rec> mergeVersions(
    a: List<T>, b: List<T>, said: Versions<T>, settled: Versions<T>, about: (T?) -> Unit, settle: (v: T, by: T?, at: Long) -> T,
): List<T> {
    fun one(x: T?, y: T?, newer: T?, id: String): T? {
        val v = said.pick(x, y, newer, id)
        about(v)
        if (v == null) return null.also { settled.leave(x, y, id) }
        return settle(v, settled.pick(x, y, newer, id), maxOf(newer?.updatedAt ?: 0, said.newestAt(id), settled.newestAt(id)))
    }
    val seen = HashSet<String>()
    val standing = mergeEach(a, b) { x, y, newer ->
        seen += newer.id
        one(x, y, newer, newer.id)
    }
    val back = said.ids.mapNotNull { id -> if (id in seen) null else one(null, null, null, id) }
    return if (back.isEmpty()) standing else standing + back
}

/** The costs, their other versions ([AppData.costVersions]), and what else was said of whether each is paid ([Aside.paid]). */
private fun mergeExpenses(a: AppData, b: AppData, rights: Rights, refusals: Refusals): Triple<List<Expense>, List<Expense>, List<Expense>> {
    val roles = rights.roles
    val cost = Versions(COST, Guarded(roles, COST, { _, s -> roles.organiserAt(s.by, s.at) }, refusals, "cost") { "change a cost" }, a.costVersions + b.costVersions, rights) { _, s ->
        rights.possible.organiser(s.by, s.at)
    }
    var costed = Stamp()
    val paid = Versions(PAID, Guarded(roles, PAID, { e, s -> rights.carriedOut(ProposalKind.COST, e.id, s, costed) }, refusals, "paid") {
        if (it.planned) "mark a cost not paid" else "mark a cost paid"
    }, a.aside.paid + b.aside.paid + a.costVersions + b.costVersions, rights) { e, s -> rights.couldCarryOut(ProposalKind.COST, e.id, s) }
    val expenses = mergeVersions(a.expenses, b.expenses, cost, paid, { costed = it?.costBy ?: Stamp() }) { v, p, at ->
        if (p == null) v.copy(planned = true, updatedAt = at).let { it.copy(paidBy = Stamp(sum = it.paidSum())) }
        else v.copy(planned = p.planned, paidBy = p.paidBy, updatedAt = at)
    }
    return Triple(expenses, cost.others(), paid.others())
}

/** The tasks, their other versions ([AppData.taskVersions]), and what else was said of whether each is done ([Aside.done]). */
private fun mergeTasks(a: AppData, b: AppData, rights: Rights, refusals: Refusals): Triple<List<Task>, List<Task>, List<Task>> {
    val roles = rights.roles
    val plan = Versions(PLAN, Guarded(roles, PLAN, { _, s -> roles.organiserAt(s.by, s.at) }, refusals, "task") { "change the task {}" }, a.taskVersions + b.taskVersions, rights) { _, s ->
        rights.possible.organiser(s.by, s.at)
    }
    var assignee: String? = null
    // Whom the other versions of a task that are kept give it to: any of them can turn out to be the one that stands.
    val given = HashSet<Pair<String, String?>>()
    if (rights.possible.severalOrganisers) for (list in listOf(a.tasks, b.tasks, a.taskVersions, b.taskVersions)) for (t in list) {
        if (PLAN.says(t) && (t.planBy.by.isEmpty() || rights.possible.organiser(t.planBy.by, t.planBy.at))) given += t.id to t.assignedTo
    }
    val done = Versions(DONE, Guarded(roles, DONE, { _, s ->
        roles.organiserAt(s.by, s.at) || (s.by == assignee && roles.memberAt(s.by, s.at))
    }, refusals, "done") { if (it.done) "tick off the task {}" else "untick the task {}" }, a.aside.done + b.aside.done + a.taskVersions + b.taskVersions, rights) { t, s ->
        rights.possible.organiser(s.by, s.at) || (rights.possible.member(s.by, s.at) && (s.by == assignee || (t.id to s.by) in given))
    }
    val tasks = mergeVersions(a.tasks, b.tasks, plan, done, { assignee = it?.assignedTo }) { v, t, at ->
        if (t == null) v.copy(done = false, updatedAt = at).let { it.copy(doneBy = Stamp(sum = it.doneSum())) }
        else v.copy(done = t.done, doneBy = t.doneBy, updatedAt = at)
    }
    return Triple(tasks, plan.others(), done.others())
}

/**
 * Photos. A receipt attached to a cost by someone who seems not to have been allowed to carry that cost out is not among them.
 * It is set aside ([Aside.receipts]) when more news could show that they were, whole, for it is a record of its own.
 */
private fun mergePhotos(a: AppData, b: AppData, rights: Rights, expenses: List<Expense>, refusals: Refusals): Pair<List<Photo>, List<Photo>> {
    val mine = a.photos + a.aside.receipts
    val theirs = b.photos + b.aside.receipts
    val merged = keepHands(mine, theirs, mergeList(mine, theirs), { it.hands }) { r, h -> r.copy(hands = h) }
    if (merged.none { it.kind == PhotoKind.RECEIPT && it.by.isNotEmpty() }) return merged to emptyList()
    val costs = expenses.associateBy { it.id }
    val aside = ArrayList<Photo>()
    val photos = merged.filter { p ->
        if (p.kind != PhotoKind.RECEIPT || p.by.isEmpty()) return@filter true
        val cost = costs[p.ownerId] ?: return@filter true
        val attached = Stamp(p.by, p.createdAt)
        rights.carriedOut(ProposalKind.COST, cost.id, attached, cost.costBy).also {
            if (it) return@also
            refusals.add("receipt", "", attached, "attach a receipt to a cost")
            if (rights.couldCarryOut(ProposalKind.COST, cost.id, attached)) aside += p
        }
    }
    return photos to aside.sortedBy { it.id }
}

/**
 * Merge two phones' datasets (or a phone's and a backup's).
 *
 * Most of a record is last-writer-wins. The protected parts listed in Rules.kt
 * are taken from the newest copy whose author was allowed to set them, so a
 * change made by someone whose role does not allow it is not accepted while
 * the rest of that record still is. Both copies are checked the same way,
 * whichever phone they came from, so every phone ends up with the same result.
 * What does not stand is kept out of sight ([Versions], [Aside]), so that none of
 * it is lost to news of roles that is still on its way.
 * Each change turned away is kept for the Organisers ([refusedChanges]).
 * Data still in 2.0's shape is brought up to 2.1 first ([upgradeRecordsTo21]).
 */
fun merge(a0: AppData, b0: AppData): AppData {
    val a = upgradeRecordsTo21(a0)
    val b = upgradeRecordsTo21(b0)
    val everyone = mergePeople(a.everyone, b.everyone)
    val people = everyone.people
    val roles = Roles(people)
    val possible = PossibleRoles(people + everyone.aside, roles.founder)
    val refusals = Refusals(roles)
    val rooms = mergeList(a.rooms, b.rooms)
    val (proposals, states) = mergeProposals(a, b, roles, possible, refusals)
    val rights = Rights(roles, possible, proposals)
    val (expenses, costVersions, paid) = mergeExpenses(a, b, rights, refusals)
    val (tasks, taskVersions, done) = mergeTasks(a, b, rights, refusals)
    val (itemsMerged, itemParts) = mergeItems(a, b, rights, rooms, refusals)
    val items = keepHands(a.items, b.items, itemsMerged, { it.hands }) { r, h -> r.copy(hands = h) }
    val byId = items.associateBy { it.id }
    val (photos, receipts) = mergePhotos(a, b, rights, expenses, refusals)
    val (hidden, hiddenParts) = mergeHidden(a, b, rights, byId, refusals)
    val (collect, collectParts) = mergeCollect(a, b, rights, byId, refusals)
    val merged = AppData(
        version = maxOf(a.version, b.version),
        move = mergeMove(a.move, b.move, roles, refusals),
        rooms = keepHands(a.rooms, b.rooms, rooms, { it.hands }) { r, h -> r.copy(hands = h) },
        items = items,
        boxes = keepHands(a.boxes, b.boxes, mergeBoxes(a.boxes, b.boxes, roles, refusals), { it.hands }) { r, h -> r.copy(hands = h) },
        photos = photos,
        tasks = tasks,
        expenses = expenses,
        supplies = mergeList(a.supplies, b.supplies),
        trips = mergeList(a.trips, b.trips),
        readings = mergeList(a.readings, b.readings),
        entries = keepHands(a.entries, b.entries, mergeList(a.entries, b.entries), { it.hands }) { r, h -> r.copy(hands = h) },
        people = people,
        proposals = proposals,
        activity = mergeList(a.activity, b.activity),
        hidden = hidden,
        collect = collect,
        damage = mergeDamage(a.damage, b.damage, roles, refusals),
        lines = mergeLines(a.lines, b.lines),
        mailbox = mergeMailbox(a.mailbox, b.mailbox, roles),
        taskVersions = taskVersions,
        costVersions = costVersions,
        aside = Aside(everyone.aside, receipts, itemParts, hiddenParts, collectParts, states, paid, done),
    )
    val kept = keepDeletionsToTheRule(merged, roles, refusals)
    val settled = settle(kept)
    noteWhereItFollows(kept, settled, roles, refusals)
    return settled.copy(refused = refusals.into(mergeList(a.refused, b.refused)))
}

/**
 * Things in a container take its place and its stamp ([mirrorContainers]), so a merge can give a thing a stamp neither
 * copy of it had: it went into a container, or one it is in came back from a deletion that did not stand. When its
 * author had no right to that move, the next merge turns it away on the thing as well as on the container, as it does
 * whenever such a copy comes in. It is noted here, by the merge that gave the stamp, so that merging the same again
 * notes nothing new.
 */
private fun noteWhereItFollows(before: AppData, after: AppData, roles: Roles, refusals: Refusals) {
    fun check(id: String, s: Stamp, was: Stamp?, sum: String) {
        if (s != was && s.by.isNotEmpty() && s.sum == sum && !roles.memberAt(s.by, s.at)) refusals.add("where", id, s, "move {}")
    }
    if (after.items !== before.items) {
        val was = before.items.associateBy { it.id }
        for (i in after.items) if (!i.deleted && i.boxId != null) check(i.id, i.whereBy, was[i.id]?.whereBy, i.whereSum())
    }
    if (after.boxes !== before.boxes) {
        val was = before.boxes.associateBy { it.id }
        for (b in after.boxes) if (!b.deleted && b.parentId != null) check(b.id, b.whereBy, was[b.id]?.whereBy, b.whereSum())
    }
}
