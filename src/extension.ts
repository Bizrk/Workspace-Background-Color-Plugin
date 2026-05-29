/**
 * Workspace Background Color VS Code Extension
 * Copyright (c) 2026 Adam Birkner, birkner.dev, Bizrk. All rights reserved.
 * Licensed under the MIT License.
 */

import * as vscode from 'vscode';

// Define the high-level semantic mappings to low-level VS Code workbench keys
const SEMANTIC_MAPPINGS: Record<string, string[]> = {
  backgroundColor: ['editor.background', 'terminal.background'],
  background: ['editor.background', 'terminal.background'],
  editorBackground: ['editor.background'],
  
  textHighlightColor: ['editor.selectionBackground'],
  textHighlight: ['editor.selectionBackground'],
  highlight: ['editor.selectionBackground'],
  selection: ['editor.selectionBackground'],
  selectionBackground: ['editor.selectionBackground'],
  
  lineHighlightColor: ['editor.lineHighlightBackground'],
  lineHighlight: ['editor.lineHighlightBackground'],
  
  titleBarBackgroundColor: ['titleBar.activeBackground', 'titleBar.inactiveBackground'],
  titleBarBackground: ['titleBar.activeBackground', 'titleBar.inactiveBackground'],
  titleBar: ['titleBar.activeBackground', 'titleBar.inactiveBackground'],
  
  titleBarForegroundColor: ['titleBar.activeForeground', 'titleBar.inactiveForeground'],
  titleBarForeground: ['titleBar.activeForeground', 'titleBar.inactiveForeground'],
  
  statusBarBackgroundColor: ['statusBar.background', 'statusBar.noFolderBackground', 'statusBar.debuggingBackground'],
  statusBarBackground: ['statusBar.background', 'statusBar.noFolderBackground', 'statusBar.debuggingBackground'],
  statusBar: ['statusBar.background', 'statusBar.noFolderBackground', 'statusBar.debuggingBackground'],
  
  statusBarForegroundColor: ['statusBar.foreground', 'statusBar.noFolderForeground', 'statusBar.debuggingForeground'],
  statusBarForeground: ['statusBar.foreground', 'statusBar.noFolderForeground', 'statusBar.debuggingForeground'],
  
  activityBarBackgroundColor: ['activityBar.background'],
  activityBarBackground: ['activityBar.background'],
  activityBar: ['activityBar.background'],
  
  activityBarForegroundColor: ['activityBar.foreground', 'activityBar.activeBorder'],
  activityBarForeground: ['activityBar.foreground', 'activityBar.activeBorder'],
  
  sideBarBackgroundColor: ['sideBar.background'],
  sideBarBackground: ['sideBar.background'],
  sideBar: ['sideBar.background'],
  
  sideBarForegroundColor: ['sideBar.foreground'],
  sideBarForeground: ['sideBar.foreground']
};

// Simple utility to parse JSON with comments (single-line // and multi-line /* */)
function parseJsonWithComments(text: string): Record<string, any> {
  const cleaned = text
    .replace(/\/\*[\s\S]*?\*\//g, '') // Remove /* multi-line comments */
    .replace(/\/\/.*/g, '');           // Remove // single-line comments
  return JSON.parse(cleaned);
}

export async function activate(context: vscode.ExtensionContext) {
  
  // Reusable function to parse and apply the workspace theme
  const applyTheme = async (silentOnMissing = false) => {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
      return;
    }
    
    const rootUri = workspaceFolders[0].uri;
    const themeUri = vscode.Uri.joinPath(rootUri, '.workspacetheme');
    
    let fileContent = '';
    try {
      const bytes = await vscode.workspace.fs.readFile(themeUri);
      fileContent = new TextDecoder('utf-8').decode(bytes);
    } catch (error) {
      // If silentOnMissing is true, we don't display a warning (e.g. on workspace open when no file exists yet)
      if (!silentOnMissing) {
        vscode.window.showWarningMessage('Workspace Theme: Could not find .workspacetheme file in the workspace root.');
      }
      return;
    }
    
    let themeConfig: Record<string, any>;
    try {
      themeConfig = parseJsonWithComments(fileContent);
    } catch (error: any) {
      vscode.window.showErrorMessage(`Workspace Theme: Failed to parse .workspacetheme. Please check JSON syntax. Error: ${error.message}`);
      return;
    }
    
    // Resolve mappings to VS Code customizations
    const newCustomizations: Record<string, string> = {};
    const appliedKeys: string[] = [];
    
    for (const [key, value] of Object.entries(themeConfig)) {
      if (typeof value !== 'string') {
        continue;
      }
      
      if (key.includes('.')) {
        // Direct VS Code color setting (e.g., "editorLineNumber.foreground")
        newCustomizations[key] = value;
        appliedKeys.push(key);
      } else if (SEMANTIC_MAPPINGS[key]) {
        // High-level semantic properties (e.g., "backgroundColor")
        for (const vsCodeKey of SEMANTIC_MAPPINGS[key]) {
          newCustomizations[vsCodeKey] = value;
          appliedKeys.push(vsCodeKey);
        }
      }
    }
    
    const workbenchConfig = vscode.workspace.getConfiguration('workbench');
    const colorCustomizationsInfo = workbenchConfig.inspect<Record<string, string>>('colorCustomizations');
    
    // Revert previously applied keys by this extension
    const previousKeys = context.workspaceState.get<string[]>('appliedKeys') || [];
    const currentWorkspaceCustomizations = { ...(colorCustomizationsInfo?.workspaceValue || {}) };
    
    let hasChanges = false;
    for (const prevKey of previousKeys) {
      if (currentWorkspaceCustomizations[prevKey] !== undefined) {
        delete currentWorkspaceCustomizations[prevKey];
        hasChanges = true;
      }
    }
    
    // Merge new customizations
    for (const [newKey, newVal] of Object.entries(newCustomizations)) {
      if (currentWorkspaceCustomizations[newKey] !== newVal) {
        currentWorkspaceCustomizations[newKey] = newVal;
        hasChanges = true;
      }
    }
    
    // Update the workspace configuration (settings.json inside .vscode/)
    if (hasChanges) {
      await workbenchConfig.update(
        'colorCustomizations', 
        Object.keys(currentWorkspaceCustomizations).length > 0 ? currentWorkspaceCustomizations : undefined, 
        vscode.ConfigurationTarget.Workspace
      );
    }
    
    // Save currently applied keys in the persistent workspace storage
    await context.workspaceState.update('appliedKeys', appliedKeys);
    
    if (!silentOnMissing) {
      vscode.window.showInformationMessage('Workspace Theme: Theme successfully applied!');
    }
  };
  
  // Reusable function to revert theme customizations
  const revertTheme = async () => {
    const workbenchConfig = vscode.workspace.getConfiguration('workbench');
    const colorCustomizationsInfo = workbenchConfig.inspect<Record<string, string>>('colorCustomizations');
    const previousKeys = context.workspaceState.get<string[]>('appliedKeys') || [];
    const currentWorkspaceCustomizations = { ...(colorCustomizationsInfo?.workspaceValue || {}) };
    
    let hasChanges = false;
    for (const prevKey of previousKeys) {
      if (currentWorkspaceCustomizations[prevKey] !== undefined) {
        delete currentWorkspaceCustomizations[prevKey];
        hasChanges = true;
      }
    }
    
    if (hasChanges) {
      await workbenchConfig.update(
        'colorCustomizations', 
        Object.keys(currentWorkspaceCustomizations).length > 0 ? currentWorkspaceCustomizations : undefined, 
        vscode.ConfigurationTarget.Workspace
      );
    }
    
    await context.workspaceState.update('appliedKeys', []);
  };
  
  // Setup File System Watcher to auto-update on file change, creation, or deletion
  let currentWatcher: vscode.FileSystemWatcher | undefined;
  const setupWatcher = () => {
    if (currentWatcher) {
      currentWatcher.dispose();
    }
    
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
      return;
    }
    
    const pattern = new vscode.RelativePattern(workspaceFolders[0], '.workspacetheme');
    currentWatcher = vscode.workspace.createFileSystemWatcher(pattern);
    
    currentWatcher.onDidChange(() => applyTheme(true));
    currentWatcher.onDidCreate(() => applyTheme(true));
    currentWatcher.onDidDelete(async () => {
      await revertTheme();
      vscode.window.showInformationMessage('Workspace Theme: .workspacetheme deleted. Colors reverted to defaults.');
    });
    
    context.subscriptions.push(currentWatcher);
  };
  
  // Run on startup
  setupWatcher();
  await applyTheme(true);
  
  // Command: Reload Theme
  const reloadCommand = vscode.commands.registerCommand('workspace-background-color.reload', async () => {
    await applyTheme(false);
  });
  
  // Command: Clear Customizations
  const clearCommand = vscode.commands.registerCommand('workspace-background-color.clear', async () => {
    await revertTheme();
    vscode.window.showInformationMessage('Workspace Theme: Customizations cleared.');
  });
  
  // Command: Create Default Theme File
  const createDefaultCommand = vscode.commands.registerCommand('workspace-background-color.createDefault', async () => {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
      vscode.window.showErrorMessage('Workspace Theme: You must open a workspace to create a default theme.');
      return;
    }
    
    const rootUri = workspaceFolders[0].uri;
    const themeUri = vscode.Uri.joinPath(rootUri, '.workspacetheme');
    
    // Check if file already exists
    try {
      await vscode.workspace.fs.stat(themeUri);
      const openChoice = await vscode.window.showWarningMessage(
        'Workspace Theme: .workspacetheme already exists. Do you want to overwrite it?', 
        'Overwrite', 
        'Cancel'
      );
      if (openChoice !== 'Overwrite') {
        return;
      }
    } catch {
      // File does not exist, safe to create
    }
    
    const defaultTemplate = `{
  "backgroundColor": "#1a1212",
  "titleBarBackgroundColor": "#281c1c",
  "statusBarBackgroundColor": "#201616",
  "activityBarBackgroundColor": "#281c1c",
  "textHighlightColor": "#ff555522"

  // =======================================================
  // PRE-CONFIGURED ALIGNING WINDOW IDENTIFIERS
  // To switch theme, copy and paste one of the sets below over the active keys above.
  // =======================================================

  // --- 🔴 CHERRY RED (Muted Dark Red) ---
  // "backgroundColor": "#1a1212",
  // "titleBarBackgroundColor": "#281c1c",
  // "statusBarBackgroundColor": "#201616",
  // "activityBarBackgroundColor": "#281c1c",
  // "textHighlightColor": "#ff555522",

  // --- 🟢 FOREST GREEN (Muted Dark Green) ---
  // "backgroundColor": "#121a12",
  // "titleBarBackgroundColor": "#1c281c",
  // "statusBarBackgroundColor": "#162016",
  // "activityBarBackgroundColor": "#1c281c",
  // "textHighlightColor": "#55ff5522",

  // --- 🔵 OCEAN BLUE (Muted Dark Blue) ---
  // "backgroundColor": "#12121a",
  // "titleBarBackgroundColor": "#1c1c28",
  // "statusBarBackgroundColor": "#161620",
  // "activityBarBackgroundColor": "#1c1c28",
  // "textHighlightColor": "#5555ff22",

  // --- 🌸 LIGHT CHERRY (Muted Light Red) ---
  // "backgroundColor": "#fff5f5",
  // "titleBarBackgroundColor": "#ffe5e5",
  // "statusBarBackgroundColor": "#ffd5d5",
  // "activityBarBackgroundColor": "#ffe5e5",
  // "textHighlightColor": "#ff555533",

  // --- 🍃 LIGHT FOREST (Muted Light Green) ---
  // "backgroundColor": "#f5fff5",
  // "titleBarBackgroundColor": "#e5ffe5",
  // "statusBarBackgroundColor": "#d5ffd5",
  // "activityBarBackgroundColor": "#e5ffe5",
  // "textHighlightColor": "#55ff5533",

  // --- 🐳 LIGHT OCEAN (Muted Light Blue) ---
  // "backgroundColor": "#f5f5ff",
  // "titleBarBackgroundColor": "#e5e5ff",
  // "statusBarBackgroundColor": "#d5d5ff",
  // "activityBarBackgroundColor": "#e5e5ff",
  // "textHighlightColor": "#5555ff33"
}
`;
    
    const encoder = new TextEncoder();
    await vscode.workspace.fs.writeFile(themeUri, encoder.encode(defaultTemplate));
    
    // Open the newly created .workspacetheme file for editing
    const doc = await vscode.workspace.openTextDocument(themeUri);
    await vscode.window.showTextDocument(doc);
    
    vscode.window.showInformationMessage('Workspace Theme: Created .workspacetheme default template. Feel free to modify it!');
  });
  
  context.subscriptions.push(reloadCommand, clearCommand, createDefaultCommand);
  
  // Re-initialize watcher and apply theme if workspace folders change (e.g. multi-root operations)
  vscode.workspace.onDidChangeWorkspaceFolders(() => {
    setupWatcher();
    applyTheme(true);
  }, null, context.subscriptions);
}

export function deactivate() {}
