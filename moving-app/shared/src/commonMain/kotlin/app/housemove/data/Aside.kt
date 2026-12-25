package app.housemove.data

import kotlinx.serialization.Serializable

/*
 * What is set aside: what does not count on the news of roles this phone has, or no longer does.
 *
 * Whether someone had the right to do something goes by the role changes a phone has heard of, and those arrive in any
 * order. Someone removed from the move can, not knowing it, make an Organiser a Decider; a phone that hears of that first
 * and of the removal later takes the Organiser for a Decider meanwhile. What they did then does not count there for now,
 * and it must not be lost by that: it is kept here, and every merge works out afresh what counts (Merge.kt).
 *
 * Nothing here is in any list, view or count, and no rule goes by it. Other versions of tasks and costs are kept the same
 * way in lists of their own ([AppData.taskVersions], [AppData.costVersions]).
 *
 * What is worth keeping:
 *  - only what more news could make count: whoever did it was given the role it takes, by someone who was given the right to;
 *  - what no longer counts because a later change took its place, only in a move that has had more than one Organiser, since
 *    only another Organiser can turn out to have taken the right to that later change away;
 *  - nothing whose check value does not hold, and at most [VERSIONS_KEPT] versions of one part.
 *
 * A part is kept as a record that holds nothing but it: the id, the part's values and its stamp, some 200 bytes. A receipt's
 * photo file is kept and passed on as if it counted ([photosWithFiles]): it is no use to have the receipt back without it.
 *
 * Costs and what else Helpers are not sent stay what they are when they are set aside ([forHelpers]).
 */

/** See Aside.kt. Written only when there is anything in it; a HouseMove from before (2.7 and earlier) takes no notice of it and sends none. */
@Serializable
data class Aside(
    /** People whom nobody with the right to seems to have added, with every grant they were given. Until one counts they are not in the move. */
    val people: List<Person> = emptyList(),
    /** Receipts attached to a cost by someone who seems not to have been allowed to. */
    val receipts: List<Photo> = emptyList(),
    /** Parts of items (decision, room, outcome, hand-over, handed over): each of these holds one part and nothing else. Several have an item's id. */
    val items: List<Item> = emptyList(),
    /** Parts of what Helpers are not sent about an item (details, asking price, sale), in the same way. */
    val hidden: List<Hidden> = emptyList(),
    /** What is to be collected at a hand-over. */
    val collect: List<Collect> = emptyList(),
    /** Suggestions as someone approved or declined them. */
    val proposals: List<Proposal> = emptyList(),
    /** Whether a cost is paid, and nothing else of it. */
    val paid: List<Expense> = emptyList(),
    /** Whether a task is done, and nothing else of it. */
    val done: List<Task> = emptyList(),
)

// ---- people ----------------------------------------------------------------------------

/** Everyone this phone has a record of: the move's people, and those set aside. Who has which role is worked out from all of their grants. */
internal val AppData.everyone: List<Person> get() = if (aside.people.isEmpty()) people else people + aside.people

/** This data with its people as [s] has them. */
internal fun AppData.withPeople(s: SettledPeople): AppData =
    if (s.people == people && s.aside == aside.people) this else copy(people = s.people, aside = aside.copy(people = s.aside))

/** This data with [p]'s record as it is here, wherever it was: among the people, or set aside. */
internal fun AppData.withRecordOf(p: Person): AppData =
    if (aside.people.any { it.id == p.id }) copy(aside = aside.copy(people = aside.people.map { if (it.id == p.id) p else it }))
    else copy(people = people.map { if (it.id == p.id) p else it })

// ---- photo files -----------------------------------------------------------------------

/**
 * Every photo whose file this phone keeps, puts in backups and passes on: the live ones, and the receipts set aside. So once
 * a receipt counts after all, its file is on the phones that have the receipt, though no list ever showed it there.
 */
internal val AppData.photosWithFiles: List<Photo> get() = if (aside.receipts.isEmpty()) livePhotos else livePhotos + aside.receipts.filter { !it.deleted }

// ---- Helpers ---------------------------------------------------------------------------

/** What of this a Helper is sent: nothing about costs, nor what else Helpers are not sent ([sentTo]). */
internal fun Aside.forHelpers(): Aside = copy(
    receipts = emptyList(), hidden = emptyList(), collect = emptyList(), paid = emptyList(), proposals = proposals.filter { it.kind != ProposalKind.COST },
)

/** Does this hold anything a Helper is not sent? */
internal fun Aside.holdsHidden(): Boolean =
    receipts.isNotEmpty() || hidden.isNotEmpty() || collect.isNotEmpty() || paid.isNotEmpty() || proposals.any { it.kind == ProposalKind.COST }

/** This, but of what Helpers are not sent exactly what [other] has. */
internal fun Aside.withHiddenOf(other: Aside): Aside = copy(
    receipts = other.receipts, hidden = other.hidden, collect = other.collect, paid = other.paid,
    proposals = proposals.filter { it.kind != ProposalKind.COST } + other.proposals.filter { it.kind == ProposalKind.COST },
)

/**
 * This without what Helpers are not sent, as far as [sent] has it: what another phone has not been sent yet stays, and so do
 * the receipts [me] attached (see [keepingUnsent]).
 */
internal fun Aside.keepingUnsent(sent: Aside, me: String): Aside {
    val gone = sent.receipts.toSet()
    return withHiddenOf(
        Aside(
            receipts = receipts.filter { it !in gone || (it.by == me && me.isNotEmpty()) },
            hidden = hidden - sent.hidden.toSet(), collect = collect - sent.collect.toSet(), paid = paid - sent.paid.toSet(), proposals = proposals - sent.proposals.toSet(),
        ),
    )
}

// ---- the work of one person --------------------------------------------------------------

/** What of this [id] did (see [workOf]). Whom they added is left out, as everything about who is in the move is there. */
internal fun Aside.workOf(id: String): Aside = Aside(
    receipts = receipts.filter { it.by == id },
    items = items.filter { i -> listOf(i.decisionBy, i.roomBy, i.outcomeBy, i.handoverBy, i.handedOverBy).any { it.by == id } },
    hidden = hidden.filter { h -> listOf(h.detailsBy, h.priceBy, h.saleBy).any { it.by == id } },
    collect = collect.filter { it.by.by == id },
    proposals = proposals.filter { it.decided.by == id },
    paid = paid.filter { it.paidBy.by == id },
    done = done.filter { it.doneBy.by == id },
)
