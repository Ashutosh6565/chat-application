import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Hash,
  Paperclip,
  LogIn,
  MessageCircleMore,
  Send,
  Sparkles,
  Users,
  Wifi,
  WifiOff
} from 'lucide-react';
import './App.css';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? 'http://localhost:3000';
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const SUGGESTED_ROOMS = ['general', 'design', 'development', 'support'];

function App() {
  const socketRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const messageEndRef = useRef(null);
  const [username, setUsername] = useState('');
  const [room, setRoom] = useState('general');
  const [joinedUser, setJoinedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileStatus, setFileStatus] = useState('');
  const [status, setStatus] = useState('Connecting');
  const [typingUser, setTypingUser] = useState('');

  useEffect(() => {
    const socket = io(SOCKET_URL, {
      autoConnect: true,
      transports: ['websocket']
    });

    socketRef.current = socket;

    socket.on('connect', () => setStatus('Connected'));
    socket.on('disconnect', () => {
      setStatus('Disconnected');
      setTypingUser('');
    });

    socket.on('room_joined', ({ user, messages: roomMessages }) => {
      setJoinedUser(user);
      setMessages(roomMessages);
      setTypingUser('');
      setFileStatus('');
    });

    socket.on('receive_message', (message) => {
      setMessages((currentMessages) => [...currentMessages, message]);
    });

    socket.on('room_users', (roomUsers) => {
      setUsers(roomUsers);
    });

    socket.on('user_joined', ({ message }) => {
      appendSystemMessage(message);
    });

    socket.on('user_left', ({ message }) => {
      appendSystemMessage(message);
    });

    socket.on('typing', ({ username: activeUsername, isTyping }) => {
      setTypingUser(isTyping ? activeUsername : '');
    });

    return () => {
      window.clearTimeout(typingTimeoutRef.current);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingUser]);

  function appendSystemMessage(text) {
    setMessages((currentMessages) => [
      ...currentMessages,
      {
        id: `system-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        text,
        username: 'System',
        createdAt: new Date().toISOString(),
        room: joinedUser?.room ?? room,
        system: true
      }
    ]);
  }

  function joinRoom(event) {
    event.preventDefault();

    const nextUsername = username.trim();
    const nextRoom = room.trim().toLowerCase();

    if (!nextUsername || !nextRoom || !socketRef.current) {
      return;
    }

    socketRef.current.emit('join_room', {
      username: nextUsername,
      room: nextRoom
    });
  }

  function sendMessage(event) {
    event.preventDefault();

    const text = messageText.trim();

    if (!text || !joinedUser || !socketRef.current) {
      return;
    }

    socketRef.current.emit('send_message', { text });
    socketRef.current.emit('typing', { isTyping: false });
    setMessageText('');
  }

  function handleMessageChange(event) {
    const nextValue = event.target.value;
    setMessageText(nextValue);

    if (!joinedUser || !socketRef.current) {
      return;
    }

    socketRef.current.emit('typing', { isTyping: true });

    window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      socketRef.current?.emit('typing', { isTyping: false });
    }, 900);
  }

  function selectSuggestedRoom(nextRoom) {
    setRoom(nextRoom);
  }

  function formatTime(createdAt) {
    return new Date(createdAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  async function uploadChatFile(event) {
    event.preventDefault();

    if (!selectedFile || !joinedUser) {
      setFileStatus('Join the chat and choose a file first.');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('socketId', joinedUser.id);

    setFileStatus('Uploading file...');
    const response = await fetch(`${API_URL}/chat/upload`, {
      method: 'POST',
      body: formData
    });

    const data = await response.json().catch(() => null);

    if (!response.ok || !data?.success) {
      setFileStatus(data?.message ?? 'File upload failed.');
      return;
    }

    setFileStatus('File sent to the room.');
    setSelectedFile(null);
    event.target.reset();
  }

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div className="hero-copy">
          <div className="brand-pill">
            <Sparkles size={16} />
            Real-time team chat
          </div>
          <h1>Send messages and files in one simple chat room.</h1>
          <p>
            Join a room, talk in real time, and upload a file with Multer so everyone in
            the room gets a clickable file message.
          </p>
        </div>

        <form className="join-card" onSubmit={joinRoom}>
          <div className="join-header">
            <div>
              <p className="section-kicker">Session setup</p>
              <h2>Enter the chat workspace</h2>
            </div>
            <span className={`status-chip ${status === 'Connected' ? 'online' : 'offline'}`}>
              {status === 'Connected' ? <Wifi size={14} /> : <WifiOff size={14} />}
              {status}
            </span>
          </div>

          <label>
            Your name
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Aarav"
              maxLength={32}
              required
            />
          </label>

          <label>
            Room
            <input
              value={room}
              onChange={(event) => setRoom(event.target.value)}
              placeholder="general"
              maxLength={40}
              required
            />
          </label>

          <div className="suggested-room-row">
            {SUGGESTED_ROOMS.map((suggestedRoom) => (
              <button
                className={`room-chip ${room === suggestedRoom ? 'active' : ''}`}
                key={suggestedRoom}
                onClick={() => selectSuggestedRoom(suggestedRoom)}
                type="button"
              >
                <Hash size={14} />
                {suggestedRoom}
              </button>
            ))}
          </div>

          <button className="primary-button" type="submit">
            <LogIn size={18} />
            Join conversation
          </button>
        </form>
      </section>

      <section className="chat-shell">
        <aside className="presence-panel" aria-label="People in the room">
          <div className="presence-header">
            <div>
              <p className="section-kicker">Active room</p>
              <h2>{joinedUser?.room ?? 'Waiting for room'}</h2>
            </div>
            <div className="presence-counter">
              <Users size={16} />
              {users.length}
            </div>
          </div>

          <div className="presence-list">
            {users.length === 0 ? (
              <div className="empty-card">
                <Users size={20} />
                <p>Join a room to see active members here.</p>
              </div>
            ) : (
              users.map((user) => (
                <article className="member-card" key={user.id}>
                  <div className="member-avatar">{user.username.slice(0, 1).toUpperCase()}</div>
                  <div>
                    <strong>{user.username}</strong>
                    <p>{user.id === joinedUser?.id ? 'You' : 'Online now'}</p>
                  </div>
                </article>
              ))
            )}
          </div>
        </aside>

        <section className="chat-panel" aria-label="Room messages">
          <header className="chat-header">
            <div>
              <p className="section-kicker">Conversation</p>
              <h2>{joinedUser ? `#${joinedUser.room}` : 'Join a room to start chatting'}</h2>
            </div>
            {joinedUser && (
              <div className="session-user">
                <span className="member-avatar small">
                  {joinedUser.username.slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <strong>{joinedUser.username}</strong>
                  <p>Connected and ready</p>
                </div>
              </div>
            )}
          </header>

          <div className="message-list">
            {messages.length === 0 ? (
              <div className="empty-card large">
                <MessageCircleMore size={32} />
                <p>No messages yet. Join a room and send the first one.</p>
              </div>
            ) : (
              messages.map((message) => {
                const mine = message.username === joinedUser?.username && !message.system;

                return (
                  <article
                    className={`message-card ${mine ? 'mine' : ''} ${message.system ? 'system' : ''}`}
                    key={message.id}
                  >
                    {!message.system && (
                      <div className="message-meta">
                        <strong>{mine ? 'You' : message.username}</strong>
                        <time>{formatTime(message.createdAt)}</time>
                      </div>
                    )}
                    <p>{message.text}</p>
                    {message.fileUrl && (
                      <a
                        className="file-link"
                        href={`${API_URL}${message.fileUrl}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Paperclip size={15} />
                        {message.fileName ?? 'Open file'}
                      </a>
                    )}
                  </article>
                );
              })
            )}
            <div ref={messageEndRef} />
          </div>

          <div className="typing-bar">{typingUser ? `${typingUser} is typing...` : ' '}</div>

          <form className="upload-strip" onSubmit={uploadChatFile}>
            <input
              accept="*/*"
              disabled={!joinedUser}
              onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
              type="file"
            />
            <button className="secondary-button" disabled={!joinedUser || !selectedFile} type="submit">
              <Paperclip size={16} />
              Send file
            </button>
            <span className="upload-hint">
              {fileStatus || (selectedFile ? selectedFile.name : 'Choose a file to share in chat')}
            </span>
          </form>

          <form className="composer" onSubmit={sendMessage}>
            <input
              value={messageText}
              onChange={handleMessageChange}
              placeholder={joinedUser ? 'Share something with the room' : 'Join a room first'}
              disabled={!joinedUser}
              maxLength={500}
            />
            <button
              className="primary-button"
              disabled={!joinedUser || !messageText.trim()}
              type="submit"
            >
              <Send size={18} />
              Send
            </button>
          </form>
        </section>
      </section>
    </main>
  );
}

export default App;
