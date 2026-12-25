package app.housemove3

import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * The lock on everything that leaves the phone. All of it comes from the one secret in the family's link: the move's name
 * and password at the service, which say nothing about the rest (HKDF-SHA256), and the keys that seal records and photos
 * (AES-256-GCM, a new nonce each time, bound to the name it is kept under so that nothing can be put in another's place).
 */
class Lock(val secret: String) {
    private val from = Base64.getUrlDecoder().decode(secret).also { require(it.size == 32) }
    val id = b64(derive("housemove3 move", 16))
    val auth = b64(derive("housemove3 auth", 32))
    private val seal = SecretKeySpec(derive("housemove3 seal", 32), "AES")
    private val names = derive("housemove3 names", 32)

    private fun derive(what: String, size: Int): ByteArray = mac(mac(ByteArray(32), from), what.encodeToByteArray() + 1).copyOf(size)
    private fun mac(key: ByteArray, m: ByteArray) = Mac.getInstance("HmacSHA256").run { init(SecretKeySpec(key, "HmacSHA256")); doFinal(m) }

    /** What [name] is called at the service, which cannot turn it back. */
    fun alias(name: String) = b64(mac(names, name.encodeToByteArray()).copyOf(16))

    fun seal(name: String, plain: ByteArray): ByteArray {
        val nonce = ByteArray(12).also { random.nextBytes(it) }
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, seal, GCMParameterSpec(128, nonce)); updateAAD(name.encodeToByteArray()) }
        return nonce + c.doFinal(plain)
    }

    /** Null when it was not sealed with this key, for this name. */
    fun open(name: String, sealed: ByteArray): ByteArray? = try {
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, seal, GCMParameterSpec(128, sealed, 0, 12)); updateAAD(name.encodeToByteArray()) }
        c.doFinal(sealed, 12, sealed.size - 12)
    } catch (_: Exception) {
        null
    }

    companion object {
        private val random = SecureRandom()
        fun b64(b: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(b)
        fun unb64(s: String): ByteArray = Base64.getUrlDecoder().decode(s)
        fun new() = Lock(b64(ByteArray(32).also { random.nextBytes(it) }))
        /** Four letters that tell this phone from the others of the family. */
        fun tag() = (1..4).map { "abcdefghjkmnpqrstuvwxyz"[random.nextInt(23)] }.joinToString("")
    }
}

/** The family's link: where the service is, and the secret that opens the move. Only [host], or this machine in tests, is trusted. */
data class Link(val base: String, val secret: String) {
    override fun toString() = "$base/#$secret"

    companion object {
        private val SECRET = Regex("[A-Za-z0-9_-]{43}")
        private val LOCAL = Regex("(127\\.0\\.0\\.1|10\\.0\\.2\\.2)(:\\d+)?")

        /** Reads a link, as it is sent or as its page hands it to the app, out of [text]; null when there is none for [host]. */
        fun read(text: String, host: String, local: Boolean = false): Link? {
            val m = Regex("(https?)://([^/#\\s]+)/?#(${SECRET.pattern})(?![A-Za-z0-9_-])").find(text)
            val n = Regex("housemove3://join/([^/#\\s]+)/(${SECRET.pattern})(?![A-Za-z0-9_-])").find(text)
            val (at, secret) = m?.let { it.groupValues[2] to it.groupValues[3] } ?: n?.let { it.groupValues[1] to it.groupValues[2] } ?: return null
            if (host.isNotEmpty() && at.equals(host, ignoreCase = true)) return Link("https://$host", secret)
            return if (local && LOCAL.matches(at)) Link("http://$at", secret) else null
        }
    }
}
