/* eslint-disable @typescript-eslint/no-explicit-any */
import NextAuth, { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { sql } from "../../../../lib/db";

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
      authorization: {
        params: {
          scope: "openid email profile https://www.googleapis.com/auth/youtube.readonly",
          prompt: "consent",
          access_type: "offline",
          response_type: "code",
        },
      },
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  callbacks: {
    async signIn({ user }) {
      if (user.email) {
        try {
          await sql`
            INSERT INTO users (email, name, image)
            VALUES (${user.email}, ${user.name}, ${user.image})
            ON CONFLICT (email)
            DO UPDATE SET name = EXCLUDED.name, image = EXCLUDED.image;
          `;
        } catch (error) {
          console.error("Neon DB Insert Error:", error);
          return false;
        }
      }
      return true;
    },

    async jwt({ token, account, user }) {
      // First time sign-in: save Google accessToken & Neon user ID
      if (account) {
        token.accessToken = account.access_token;
      }
      if (user?.email) {
        try {
          const rows = await sql`
            SELECT id FROM users WHERE email = ${user.email} LIMIT 1;
          `;
          if (rows.length > 0) {
            token.userId = rows[0].id;
          }
        } catch (error) {
          console.error("Neon DB Fetch User ID Error:", error);
        }
      }
      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.userId;
      }
      (session as any).accessToken = token.accessToken;
      return session;
    },
  },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };