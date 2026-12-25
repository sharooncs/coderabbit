package app.housemove3

import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import okhttp3.Call
import okhttp3.Callback
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener

/** The service said no: 404 the move is not there (any more), 403 it is another one, 507 it is full. */
class Refused(val code: Int) : IOException("refused: $code")

@Serializable data class Put(val k: String, val b: String, val base: Long)
@Serializable data class SyncAsk(val since: Long, val put: List<Put>)
@Serializable data class Record(val k: String, val seq: Long, val b: String)
@Serializable data class SyncAnswer(val seq: Long, val more: Boolean = false, val took: Map<String, Long> = emptyMap(), val records: List<Record> = emptyList())
@Serializable data class NumbersAsk(val count: Int, val atLeast: Int, val phone: Boolean)
@Serializable data class NumbersAnswer(val from: Int, val count: Int, val phone: Int)

/** The family service (family/worker.js), for the move that [lock] opens. */
class Net(private val base: String, private val lock: Lock) {
    private val json = "application/json".toMediaType()
    private val bytes = "application/octet-stream".toMediaType()
    private fun ask(path: String) = Request.Builder().url("$base/v1/${lock.id}$path").header("Authorization", "Bearer ${lock.auth}")

    private suspend fun send(r: Request): ByteArray = suspendCancellableCoroutine { c ->
        val call = client.newCall(r)
        c.invokeOnCancellation { call.cancel() }
        call.enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) { if (c.isActive) c.resumeWithException(e) }
            override fun onResponse(call: Call, response: Response) {
                val got = try { response.use { if (it.isSuccessful) it.body.bytes() else throw Refused(it.code) } } catch (e: IOException) { if (c.isActive) c.resumeWithException(e); return }
                if (c.isActive) c.resume(got)
            }
        })
    }
    private suspend fun post(path: String, body: String) = send(ask(path).post(body.toRequestBody(json)).build()).decodeToString()

    /** Starts the move at the service, or finds it there. */
    suspend fun open() { send(ask("").put(RequestBody.EMPTY).build()) }
    suspend fun sync(what: SyncAsk): SyncAnswer = MoveJson.decodeFromString(post("/sync", MoveJson.encodeToString(what)))
    suspend fun numbers(what: NumbersAsk): NumbersAnswer = MoveJson.decodeFromString(post("/numbers", MoveJson.encodeToString(what)))
    suspend fun putPhoto(name: String, sealed: ByteArray) { send(ask("/photo/${lock.alias(name)}").put(sealed.toRequestBody(bytes)).build()) }

    /** Null while its phone has not sent it yet. */
    suspend fun photo(name: String): ByteArray? = try { send(ask("/photo/${lock.alias(name)}").build()) } catch (e: Refused) { if (e.code == 404) null else throw e }
    suspend fun delete() { send(ask("").delete().build()) }

    /** Calls [heard] whenever another phone has sent something, until closed; [ended] when the line drops. */
    fun listen(heard: () -> Unit, ended: () -> Unit): WebSocket = client.newWebSocket(ask("/live").build(), object : WebSocketListener() {
        override fun onOpen(webSocket: WebSocket, response: Response) = heard()
        override fun onMessage(webSocket: WebSocket, text: String) { if (text != "pong") heard() }
        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null); heard(); ended() }
        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = ended()
    })

    private companion object {
        val client by lazy { OkHttpClient.Builder().connectTimeout(10, TimeUnit.SECONDS).callTimeout(90, TimeUnit.SECONDS).pingInterval(40, TimeUnit.SECONDS).build() }
    }
}
